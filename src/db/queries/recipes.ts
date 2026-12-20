import { and, asc, count, desc, eq, inArray, ne, type SQL, sql } from 'drizzle-orm';
import { ForbiddenError, UserFacingError } from '@/libs/errors';
import { deleteImageObjects } from '@/libs/image-store';
import type { ImageRef } from '@/libs/images';
import type { IngredientFacts, Quantity } from '@/libs/kitchen';
import { type RatingStats, ratingStats } from '@/libs/rating';
import { type Difficulty, type RecipeStatus, totalMinutes } from '@/libs/recipe';
import { slugify, uniqueSlug } from '@/libs/slug';
import type { RecipeInput } from '@/schemas/recipe-schema';
import { type Db, db, type Tx } from '../client';
import { category, image, ingredientGroup, recipe, recipeIngredient, recipeStep, recipeTag, tag } from '../schema';
import { deleteImageRows } from './images';
import { getIngredientFacts } from './ingredients';
import { lockRatingStats } from './locks';
import { saveTagEntry } from './taxonomy';

type TaxonomyRef = { id: string; name: string; slug: string };

export type RecipeView = {
  id: string;
  slug: string;
  status: RecipeStatus;
  title: string;
  summary: string;
  cover: ImageRef | null;
  baseServings: number;
  prepMinutes: number | null;
  cookMinutes: number | null;
  restMinutes: number | null;
  totalMinutes: number;
  difficulty: Difficulty;
  category: TaxonomyRef;
  tags: TaxonomyRef[];
  groups: {
    id: string;
    name: string | null;
    lines: { id: string; quantity: Quantity; note: string | null; ingredient: IngredientFacts }[];
  }[];
  steps: { id: string; position: number; text: string; image: ImageRef | null }[];
  publishedAt: Date | null;
};

export type RecipeCard = {
  id: string;
  slug: string;
  title: string;
  cover: ImageRef | null;
  totalMinutes: number;
  /** The Grundportionenzahl, for what a card offers per portion (the Einkaufsliste on the Merkliste). */
  baseServings: number;
  category: { name: string; slug: string };
  /** Null while the recipe has no Bewertung. */
  rating: RatingStats | null;
};

export type AuthorRecipeRow = { id: string; title: string; status: RecipeStatus; categoryName: string; updatedAt: Date };

// --- extension points -------------------------------------------------------------

type AfterRecipeChange = (tx: Tx, recipeId: string) => Promise<void>;

const afterRecipeSavedHooks: AfterRecipeChange[] = [];
const afterRecipeStatusChangedHooks: AfterRecipeChange[] = [];

/** Runs `fn` inside the transaction of every `saveRecipe`, after the whole recipe is written; the transaction holds `lockRatingStats`. */
export function registerAfterRecipeSaved(fn: AfterRecipeChange): void {
  afterRecipeSavedHooks.push(fn);
}

/**
 * Runs `fn` inside the transaction of every publish, unpublish and deletion,
 * after the change. After a deletion the recipe's rows are gone.
 */
export function registerAfterRecipeStatusChanged(fn: AfterRecipeChange): void {
  afterRecipeStatusChangedHooks.push(fn);
}

async function runHooks(hooks: AfterRecipeChange[], tx: Tx, recipeId: string): Promise<void> {
  for (const hook of hooks) await hook(tx, recipeId);
}

// --- reading ----------------------------------------------------------------------

const imageColumns = { imageId: image.id, width: image.width, height: image.height, variantWidths: image.variantWidths };

function imageRef(row: {
  imageId: string | null;
  width: number | null;
  height: number | null;
  variantWidths: number[] | null;
}): ImageRef | null {
  if (row.imageId === null || row.width === null || row.height === null || row.variantWidths === null) return null;
  return { imageId: row.imageId, width: row.width, height: row.height, variantWidths: row.variantWidths };
}

/**
 * The one way to build `RecipeCard`s: every card list (home page, Merkliste,
 * search) selects through here with its own filter and order. Without
 * `limit` every match is returned.
 */
export async function selectRecipeCards(
  query: { where: SQL | undefined; orderBy: SQL[]; limit?: number; offset?: number },
  handle: Db | Tx = db,
): Promise<RecipeCard[]> {
  const select = handle
    .select({
      id: recipe.id,
      slug: recipe.slug,
      title: recipe.title,
      prepMinutes: recipe.prepMinutes,
      cookMinutes: recipe.cookMinutes,
      restMinutes: recipe.restMinutes,
      baseServings: recipe.baseServings,
      categoryName: category.name,
      categorySlug: category.slug,
      ratingAvg: recipe.ratingAvg,
      ratingCount: recipe.ratingCount,
      ...imageColumns,
    })
    .from(recipe)
    .innerJoin(category, eq(category.id, recipe.categoryId))
    .leftJoin(image, eq(image.id, recipe.coverImageId))
    .where(query.where)
    .orderBy(...query.orderBy)
    .offset(query.offset ?? 0)
    .$dynamic();
  const rows = await (query.limit === undefined ? select : select.limit(query.limit));
  return rows.map((row) => ({
    id: row.id,
    slug: row.slug,
    title: row.title,
    cover: imageRef(row),
    totalMinutes: totalMinutes(row),
    baseServings: row.baseServings,
    category: { name: row.categoryName, slug: row.categorySlug },
    rating: ratingStats(row.ratingAvg, row.ratingCount),
  }));
}

const isPublished = eq(recipe.status, 'published');

/** Refuses with `message` unless the recipe exists and is published: members act only on what they can see. */
export async function assertRecipePublished(recipeId: string, message: string, handle: Db | Tx = db): Promise<void> {
  const [row] = await handle.select({ status: recipe.status }).from(recipe).where(eq(recipe.id, recipeId));
  if (row?.status !== 'published') throw new ForbiddenError(message);
}

/** Every recipe, drafts too, last changed first. */
export async function listRecipesForAuthor(handle: Db | Tx = db): Promise<AuthorRecipeRow[]> {
  return handle
    .select({ id: recipe.id, title: recipe.title, status: recipe.status, categoryName: category.name, updatedAt: recipe.updatedAt })
    .from(recipe)
    .innerJoin(category, eq(category.id, recipe.categoryId))
    .orderBy(desc(recipe.updatedAt));
}

/** Slug and last change of every published recipe, for the sitemap. */
export async function listPublishedRecipeSlugs(handle: Db | Tx = db): Promise<{ slug: string; updatedAt: Date }[]> {
  return handle.select({ slug: recipe.slug, updatedAt: recipe.updatedAt }).from(recipe).where(isPublished).orderBy(asc(recipe.slug));
}

/** Whole recipes matching `where`, in no particular order. */
async function loadRecipeViews(where: SQL | undefined, handle: Db | Tx): Promise<RecipeView[]> {
  const rows = await handle
    .select({ recipe, categoryName: category.name, categorySlug: category.slug, ...imageColumns })
    .from(recipe)
    .innerJoin(category, eq(category.id, recipe.categoryId))
    .leftJoin(image, eq(image.id, recipe.coverImageId))
    .where(where);
  if (rows.length === 0) return [];
  const ids = rows.map((row) => row.recipe.id);

  const [tags, groups, lines, steps] = await Promise.all([
    handle
      .select({ recipeId: recipeTag.recipeId, id: tag.id, name: tag.name, slug: tag.slug })
      .from(recipeTag)
      .innerJoin(tag, eq(tag.id, recipeTag.tagId))
      .where(inArray(recipeTag.recipeId, ids))
      .orderBy(asc(sql`lower(${tag.name})`)),
    handle.select().from(ingredientGroup).where(inArray(ingredientGroup.recipeId, ids)).orderBy(asc(ingredientGroup.position)),
    handle
      .select({ line: recipeIngredient })
      .from(recipeIngredient)
      .innerJoin(ingredientGroup, eq(ingredientGroup.id, recipeIngredient.groupId))
      .where(inArray(ingredientGroup.recipeId, ids))
      .orderBy(asc(recipeIngredient.position)),
    handle
      .select({ step: recipeStep, ...imageColumns })
      .from(recipeStep)
      .leftJoin(image, eq(image.id, recipeStep.imageId))
      .where(inArray(recipeStep.recipeId, ids))
      .orderBy(asc(recipeStep.position)),
  ]);
  const facts = await getIngredientFacts([...new Set(lines.map(({ line }) => line.ingredientId))], handle);

  return rows.map(({ recipe: row, categoryName, categorySlug, ...cover }) => ({
    id: row.id,
    slug: row.slug,
    status: row.status,
    title: row.title,
    summary: row.summary,
    cover: imageRef(cover),
    baseServings: row.baseServings,
    prepMinutes: row.prepMinutes,
    cookMinutes: row.cookMinutes,
    restMinutes: row.restMinutes,
    totalMinutes: totalMinutes(row),
    difficulty: row.difficulty,
    category: { id: row.categoryId, name: categoryName, slug: categorySlug },
    tags: tags.filter((entry) => entry.recipeId === row.id).map(({ recipeId: _, ...entry }) => entry),
    groups: groups
      .filter((group) => group.recipeId === row.id)
      .map((group) => ({
        id: group.id,
        name: group.name,
        lines: lines
          .filter(({ line }) => line.groupId === group.id)
          .map(({ line }) => {
            const ingredient = facts.get(line.ingredientId);
            // `recipe_ingredient.ingredient_id` is a restricting foreign key, so the ingredient exists.
            if (!ingredient) throw new Error(`Ingredient ${line.ingredientId} of recipe ${row.id} is missing`);
            const quantity: Quantity = line.amount !== null && line.unit !== null ? { amount: line.amount, unit: line.unit } : null;
            return { id: line.id, quantity, note: line.note, ingredient };
          }),
      })),
    steps: steps
      .filter(({ step }) => step.recipeId === row.id)
      .map(({ step, ...stepImage }) => ({ id: step.id, position: step.position, text: step.text, image: imageRef(stepImage) })),
    publishedAt: row.publishedAt,
  }));
}

/** A recipe by its slug; drafts only with `includeDrafts`. */
export async function getRecipeView(
  { slug, includeDrafts }: { slug: string; includeDrafts: boolean },
  handle: Db | Tx = db,
): Promise<RecipeView | null> {
  const [view] = await loadRecipeViews(includeDrafts ? eq(recipe.slug, slug) : and(eq(recipe.slug, slug), isPublished), handle);
  return view ?? null;
}

/** A recipe by id in any status, for the editor. */
export async function getRecipeViewById(id: string, handle: Db | Tx = db): Promise<RecipeView | null> {
  const [view] = await loadRecipeViews(eq(recipe.id, id), handle);
  return view ?? null;
}

/** The published recipes among `ids`, in the order of `ids`. For the Merkliste and the Einkaufsliste. */
export async function getRecipeViewsByIds(ids: string[], handle: Db | Tx = db): Promise<RecipeView[]> {
  if (ids.length === 0) return [];
  const views = await loadRecipeViews(and(inArray(recipe.id, ids), isPublished), handle);
  const byId = new Map(views.map((view) => [view.id, view]));
  return ids.flatMap((id) => byId.get(id) ?? []);
}

// --- writing ----------------------------------------------------------------------

/** The ids of the tags named `names` (compared case-insensitively), creating those that do not exist yet. */
async function tagIdsFor(names: string[], tx: Tx): Promise<string[]> {
  const ids = new Set<string>();
  for (const name of new Set(names.map((entry) => entry.trim()))) {
    const [existing] = await tx
      .select({ id: tag.id })
      .from(tag)
      .where(eq(sql`lower(${tag.name})`, name.toLowerCase()));
    ids.add(existing?.id ?? (await saveTagEntry({ name }, tx)).id);
  }
  return [...ids];
}

/**
 * Stores the whole recipe in one transaction: the recipe row is created or
 * updated, then its groups, recipe ingredients, steps and tag assignments are
 * deleted and written again from `input`. Two tabs saving one after the other
 * leave exactly the second save, never a mix or duplicates.
 */
export async function saveRecipe(input: RecipeInput, handle: Db | Tx = db): Promise<{ id: string; slug: string }> {
  return handle.transaction(async (tx) => {
    // First, like every writer of several recipe rows: merging ingredients and deleting tags lock
    // recipe ingredients and tag assignments before recipe rows, this the other way round.
    await lockRatingStats(tx);
    const id = input.id ?? crypto.randomUUID();
    const slug = await uniqueSlug(slugify(input.slug) || slugify(input.title), 'rezept', async (candidate) => {
      const [taken] = await tx
        .select({ id: recipe.id })
        .from(recipe)
        .where(and(eq(recipe.slug, candidate), ne(recipe.id, id)));
      return taken !== undefined;
    });
    const columns = {
      slug,
      title: input.title,
      summary: input.summary,
      coverImageId: input.coverImageId,
      baseServings: input.baseServings,
      prepMinutes: input.prepMinutes,
      cookMinutes: input.cookMinutes,
      restMinutes: input.restMinutes,
      difficulty: input.difficulty,
      categoryId: input.categoryId,
      updatedAt: new Date(),
    };
    if (input.id) {
      const [row] = await tx.update(recipe).set(columns).where(eq(recipe.id, id)).returning({ id: recipe.id });
      if (!row) throw new UserFacingError('Dieses Rezept gibt es nicht mehr.', 404);
    } else {
      await tx.insert(recipe).values({ id, ...columns });
    }

    await tx.delete(ingredientGroup).where(eq(ingredientGroup.recipeId, id));
    await tx.delete(recipeStep).where(eq(recipeStep.recipeId, id));
    await tx.delete(recipeTag).where(eq(recipeTag.recipeId, id));

    const groups = input.groups.map((group, position) => ({ id: crypto.randomUUID(), recipeId: id, name: group.name, position }));
    await tx.insert(ingredientGroup).values(groups);
    const lines = input.groups.flatMap((group, groupIndex) =>
      group.lines.map((line, position) => ({
        id: crypto.randomUUID(),
        // `!`: `groups` was built from `input.groups` index by index.
        groupId: groups[groupIndex]!.id,
        ingredientId: line.ingredientId,
        amount: line.quantity?.amount ?? null,
        unit: line.quantity?.unit ?? null,
        note: line.note,
        position,
      })),
    );
    if (lines.length > 0) await tx.insert(recipeIngredient).values(lines);
    if (input.steps.length > 0) {
      await tx.insert(recipeStep).values(
        input.steps.map((step, position) => ({
          id: crypto.randomUUID(),
          recipeId: id,
          position,
          text: step.text,
          imageId: step.imageId,
        })),
      );
    }
    const tagIds = await tagIdsFor(input.tags, tx);
    if (tagIds.length > 0) await tx.insert(recipeTag).values(tagIds.map((tagId) => ({ recipeId: id, tagId })));

    // A published recipe stays fit for publishing; taking parts away needs going back to draft first.
    const [stored] = await tx.select({ status: recipe.status }).from(recipe).where(eq(recipe.id, id));
    if (stored?.status === 'published') {
      const missing = await missingForPublishing(id, tx);
      if (missing.length > 0) {
        throw new UserFacingError(
          `Ein veröffentlichtes Rezept braucht ${missing.join(', ')}. Setz es zuerst zurück auf Entwurf, wenn du das entfernen willst.`,
        );
      }
    }

    await runHooks(afterRecipeSavedHooks, tx, id);
    return { id, slug };
  });
}

/** What publishing still needs, in German, or an empty list. */
async function missingForPublishing(id: string, tx: Tx): Promise<string[]> {
  const [row] = await tx.select({ coverImageId: recipe.coverImageId }).from(recipe).where(eq(recipe.id, id));
  if (!row) throw new UserFacingError('Dieses Rezept gibt es nicht mehr.', 404);
  const [[lines], [steps]] = await Promise.all([
    tx
      .select({ total: count() })
      .from(recipeIngredient)
      .innerJoin(ingredientGroup, eq(ingredientGroup.id, recipeIngredient.groupId))
      .where(eq(ingredientGroup.recipeId, id)),
    tx.select({ total: count() }).from(recipeStep).where(eq(recipeStep.recipeId, id)),
  ]);
  const missing: string[] = [];
  if (row.coverImageId === null) missing.push('ein Titelfoto');
  if (!lines?.total) missing.push('mindestens eine Rezeptzutat');
  if (!steps?.total) missing.push('mindestens ein Zubereitungsschritt');
  return missing;
}

/** Makes the recipe visible to visitors. Needs a cover photo, a recipe ingredient and a step; keeps the first `published_at`. */
export async function publishRecipe(id: string, handle: Db | Tx = db): Promise<void> {
  await handle.transaction(async (tx) => {
    // The status hooks rewrite every recipe row; the lock comes before this recipe's row lock.
    await lockRatingStats(tx);
    const missing = await missingForPublishing(id, tx);
    if (missing.length > 0) throw new UserFacingError(`Zum Veröffentlichen fehlt noch: ${missing.join(', ')}.`);
    await tx
      .update(recipe)
      .set({ status: 'published', publishedAt: sql`coalesce(${recipe.publishedAt}, now())`, updatedAt: new Date() })
      .where(eq(recipe.id, id));
    await runHooks(afterRecipeStatusChangedHooks, tx, id);
  });
}

/** Takes the recipe back to a draft, hidden from visitors. */
export async function unpublishRecipe(id: string, handle: Db | Tx = db): Promise<void> {
  await handle.transaction(async (tx) => {
    await lockRatingStats(tx);
    const [row] = await tx
      .update(recipe)
      .set({ status: 'draft', updatedAt: new Date() })
      .where(eq(recipe.id, id))
      .returning({ id: recipe.id });
    if (!row) throw new UserFacingError('Dieses Rezept gibt es nicht mehr.', 404);
    await runHooks(afterRecipeStatusChangedHooks, tx, id);
  });
}

/** Deletes the recipe with everything in it, then its photos' objects in the media bucket. */
export async function deleteRecipe(id: string, handle: Db | Tx = db): Promise<void> {
  const images = await handle.transaction(async (tx) => {
    await lockRatingStats(tx);
    const stepImages = await tx.select({ imageId: recipeStep.imageId }).from(recipeStep).where(eq(recipeStep.recipeId, id));
    const [row] = await tx.delete(recipe).where(eq(recipe.id, id)).returning({ coverImageId: recipe.coverImageId });
    if (!row) throw new UserFacingError('Dieses Rezept gibt es nicht mehr.', 404);
    await runHooks(afterRecipeStatusChangedHooks, tx, id);
    const imageIds = [row.coverImageId, ...stepImages.map((step) => step.imageId)].filter((imageId) => imageId !== null);
    return deleteImageRows(imageIds, tx);
  });
  // The recipe is gone for good once the transaction commits. A bucket failure
  // now only leaves orphaned photo objects, so it is logged instead of failing a
  // delete that already happened.
  await deleteImageObjects(images).catch((error: unknown) => {
    console.error(`[deleteRecipe] photo objects of recipe ${id} stay in the bucket:`, images.map((image) => image.id).join(', '), error);
  });
}
