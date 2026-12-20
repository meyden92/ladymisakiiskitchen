import { and, asc, count, desc, eq, exists, gte, inArray, lte, notExists, type SQL, sql } from 'drizzle-orm';
import { type PageWindow, pageWindow } from '@/libs/paging';
import { DIFFICULTIES, difficultyLabel } from '@/libs/recipe';
import { RECIPES_PAGE_SIZE, type RecipeSearch, type RecipeSearchParam, type RecipeSort } from '@/schemas/recipe-search-schema';
import { type Db, db, type Tx } from '../client';
import { category, ingredient, ingredientGroup, recipe, recipeIngredient, recipeTag, tag } from '../schema';
import { registerAfterIngredientsChanged } from './ingredients';
import { type RecipeCard, registerAfterRecipeSaved, selectRecipeCards } from './recipes';
import { registerAfterTagsChanged } from './taxonomy';

// --- search documents ---------------------------------------------------------------

/**
 * Recomputes the `search_document` of `recipeIds` from their current title,
 * tags, ingredient names and summary (`jk_recipe_search_document`, defined in
 * the migration that added the column). Every caller takes `lockRatingStats`
 * first in its transaction, like the Bewertung statistics recompute that
 * rewrites every row.
 */
export async function refreshSearchDocuments(tx: Tx, recipeIds: string[]): Promise<void> {
  if (recipeIds.length === 0) return;
  await tx
    .update(recipe)
    .set({ searchDocument: sql`jk_recipe_search_document(${recipe.id})` })
    .where(inArray(recipe.id, recipeIds));
}

registerAfterRecipeSaved((tx, recipeId) => refreshSearchDocuments(tx, [recipeId]));
registerAfterIngredientsChanged((tx, { recipeIds }) => refreshSearchDocuments(tx, recipeIds));
registerAfterTagsChanged((tx, { recipeIds }) => refreshSearchDocuments(tx, recipeIds));

// --- resolving the URL's references ---------------------------------------------------

export type NamedIngredient = { id: string; name: string };

/**
 * `search` without the category, tags and ingredients that do not exist,
 * the parameters that lost a value that way, and the names of the remaining
 * ingredients for the chips.
 */
export async function resolveRecipeSearch(
  search: RecipeSearch,
  handle: Db | Tx = db,
): Promise<{ search: RecipeSearch; ignored: RecipeSearchParam[]; ingredients: NamedIngredient[] }> {
  const ingredientIds = [...(search.mit ?? []), ...(search.ohne ?? [])];
  const [categories, tags, ingredients] = await Promise.all([
    search.kategorie ? handle.select({ slug: category.slug }).from(category).where(eq(category.slug, search.kategorie)) : [],
    search.tags ? handle.select({ slug: tag.slug }).from(tag).where(inArray(tag.slug, search.tags)) : [],
    ingredientIds.length > 0
      ? handle.select({ id: ingredient.id, name: ingredient.name }).from(ingredient).where(inArray(ingredient.id, ingredientIds))
      : [],
  ]);
  const knownTags = new Set(tags.map((row) => row.slug));
  const knownIngredients = new Set(ingredients.map((row) => row.id));
  const resolved: RecipeSearch = {
    ...search,
    kategorie: categories.length > 0 ? search.kategorie : undefined,
    tags: keepKnown(search.tags, knownTags),
    mit: keepKnown(search.mit, knownIngredients),
    ohne: keepKnown(search.ohne, knownIngredients),
  };
  const ignored = (['kategorie', 'tags', 'mit', 'ohne'] as const).filter(
    (param) => (search[param]?.length ?? 0) !== (resolved[param]?.length ?? 0),
  );
  return { search: resolved, ignored, ingredients };
}

/** The known `values`, or undefined when none is left. */
function keepKnown(values: string[] | undefined, known: Set<string>): string[] | undefined {
  const kept = values?.filter((value) => known.has(value));
  return kept && kept.length > 0 ? kept : undefined;
}

// --- searching ------------------------------------------------------------------------

/** Working, cooking and resting time together, the same rule as `totalMinutes` in src/libs/recipe. */
const totalMinutesSql = sql<number>`(coalesce(${recipe.prepMinutes}, 0) + coalesce(${recipe.cookMinutes}, 0) + coalesce(${recipe.restMinutes}, 0))`;

function usesIngredient(ingredientIds: string[]) {
  return db
    .select({ one: sql`1` })
    .from(ingredientGroup)
    .innerJoin(recipeIngredient, eq(recipeIngredient.groupId, ingredientGroup.id))
    .where(and(eq(ingredientGroup.recipeId, recipe.id), inArray(recipeIngredient.ingredientId, ingredientIds)));
}

function hasTag(slug: string) {
  return db
    .select({ one: sql`1` })
    .from(recipeTag)
    .innerJoin(tag, eq(tag.id, recipeTag.tagId))
    .where(and(eq(recipeTag.recipeId, recipe.id), eq(tag.slug, slug)));
}

/** The order of a sorting; newest first breaks ties, the id keeps pages stable. */
function orderBy(sort: RecipeSort | undefined, query: SQL | undefined): SQL[] {
  const newest = [desc(recipe.publishedAt), asc(recipe.id)];
  // Without a chosen sorting a search term sorts by relevance.
  if (sort === undefined) return query ? [sql`ts_rank(${recipe.searchDocument}, ${query}) desc`, ...newest] : newest;
  switch (sort) {
    case 'neu':
      return newest;
    case 'beliebt':
      // `popularity_score` is only meaningful among published recipes, which is all a search returns.
      return [desc(recipe.popularityScore), ...newest];
    case 'schnell':
      return [asc(totalMinutesSql), ...newest];
    default: {
      const unhandled: never = sort;
      throw new Error(`Unhandled sorting: ${unhandled}`);
    }
  }
}

/**
 * One page of the published recipes matching `search`, with the number of all
 * matches. A page past the last one answers the last one; `page` says which.
 * Expects category, tags and ingredients that exist (`resolveRecipeSearch`).
 */
export async function searchRecipes(
  search: RecipeSearch,
  { limit = RECIPES_PAGE_SIZE }: { limit?: number } = {},
  handle: Db | Tx = db,
): Promise<{ items: RecipeCard[]; total: number } & PageWindow> {
  // `websearch_to_tsquery` takes any text without a syntax error; one with only stop words is empty and filters nothing.
  // `jk_german` is the search documents' configuration (stop words, unaccent, German stemmer; see the migration).
  const query = search.q ? sql`websearch_to_tsquery('jk_german', ${search.q})` : undefined;
  const difficulty = DIFFICULTIES.find((entry) => difficultyLabel(entry) === search.schwierigkeit);
  const where = and(
    eq(recipe.status, 'published'),
    query && sql`(numnode(${query}) = 0 or ${recipe.searchDocument} @@ ${query})`,
    search.kategorie
      ? inArray(recipe.categoryId, db.select({ id: category.id }).from(category).where(eq(category.slug, search.kategorie)))
      : undefined,
    ...(search.tags ?? []).map((slug) => exists(hasTag(slug))),
    search.maxMinuten ? lte(totalMinutesSql, search.maxMinuten) : undefined,
    difficulty ? eq(recipe.difficulty, difficulty) : undefined,
    // A recipe without Bewertung has no `rating_avg` and never passes.
    search.minSterne ? gte(recipe.ratingAvg, search.minSterne) : undefined,
    ...(search.mit ?? []).map((id) => exists(usesIngredient([id]))),
    search.ohne ? notExists(usesIngredient(search.ohne)) : undefined,
  );
  const [counted] = await handle.select({ total: count() }).from(recipe).where(where);
  const total = counted?.total ?? 0;
  const window = pageWindow(search.seite ?? 1, total, limit);
  const items = await selectRecipeCards({ where, orderBy: orderBy(search.sortierung, query), limit, offset: window.offset }, handle);
  return { items, total, ...window };
}
