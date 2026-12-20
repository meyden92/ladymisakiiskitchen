import { z } from 'zod';
import { STARS } from '@/libs/rating';
import { DIFFICULTIES, difficultyLabel } from '@/libs/recipe';

/** Search vocabulary of the recipe list, shared by the route, the server and the query. Imported by the browser. */

export const RECIPES_PAGE_SIZE = 24;
export const MAX_MINUTES_CHOICES = [15, 30, 45, 60, 90, 120] as const;
export const RECIPE_SORTS = ['neu', 'beliebt', 'schnell'] as const;
export type RecipeSort = (typeof RECIPE_SORTS)[number];
/** At most this many ingredients each in „Muss enthalten“ and „Darf nicht enthalten“. */
export const MAX_SEARCH_INGREDIENTS = 10;

export const INGREDIENT_CONFLICT_MESSAGE = 'Eine Zutat kann nicht gleichzeitig enthalten und ausgeschlossen sein.';

const slugSchema = z
  .string()
  .max(100)
  .regex(/^[a-z0-9-]+$/);

/** `?tags=a` arrives as a string, `?tags=a&tags=b` and the router's own JSON as an array; both become a de-duplicated list. */
function listOf(item: z.ZodString, max?: number) {
  const list = z.array(item).min(1);
  return z
    .preprocess((value) => (typeof value === 'string' ? [value] : value), max === undefined ? list : list.max(max))
    .transform((values) => [...new Set(values)]);
}

const ingredientIdsSchema = listOf(z.string().min(1).max(100), MAX_SEARCH_INGREDIENTS);

/**
 * The search parameters of `/rezepte`. Every field is optional, and a value
 * that does not parse is dropped (the field's default) instead of failing the
 * page: the URL is typed by hand as often as it is built by the page.
 */
export const recipeSearchSchema = z.object({
  q: z
    // The router parses `?q=1000` as a number.
    .preprocess((value) => (typeof value === 'number' ? String(value) : value), z.string().trim().max(200))
    .transform((q) => q || undefined)
    .optional()
    .catch(undefined),
  kategorie: slugSchema.optional().catch(undefined),
  tags: listOf(slugSchema).optional().catch(undefined),
  maxMinuten: z.coerce.number().pipe(z.literal(MAX_MINUTES_CHOICES)).optional().catch(undefined),
  schwierigkeit: z.enum(DIFFICULTIES.map(difficultyLabel)).optional().catch(undefined),
  minSterne: z.coerce.number().pipe(z.literal(STARS)).optional().catch(undefined),
  mit: ingredientIdsSchema.optional().catch(undefined),
  ohne: ingredientIdsSchema.optional().catch(undefined),
  sortierung: z.enum(RECIPE_SORTS).optional().catch(undefined),
  seite: z.coerce.number().int().min(1).optional().catch(undefined),
});
export type RecipeSearch = z.infer<typeof recipeSearchSchema>;
export type RecipeSearchParam = keyof RecipeSearch;

/** The German name of each parameter, for the notice about dropped ones. */
export const RECIPE_SEARCH_PARAM_LABELS = {
  q: 'Suchbegriff',
  kategorie: 'Kategorie',
  tags: 'Tags',
  maxMinuten: 'Zeit',
  schwierigkeit: 'Schwierigkeit',
  minSterne: 'Mindestbewertung',
  mit: 'Muss enthalten',
  ohne: 'Darf nicht enthalten',
  sortierung: 'Sortierung',
  seite: 'Seite',
} as const satisfies Record<RecipeSearchParam, string>;

const PARAMS = Object.keys(RECIPE_SEARCH_PARAM_LABELS) as RecipeSearchParam[]; // as: Object.keys loses the key union; the labels list every parameter

/** The parameters `raw` (the URL as the router parsed it) carried that `parsed` had to drop. */
export function droppedSearchParams(raw: Record<string, unknown>, parsed: RecipeSearch): RecipeSearchParam[] {
  return PARAMS.filter((param) => raw[param] !== undefined && parsed[param] === undefined);
}

/** The ingredients that are in both „Muss enthalten“ and „Darf nicht enthalten“. */
export function conflictingIngredientIds({ mit = [], ohne = [] }: Pick<RecipeSearch, 'mit' | 'ohne'>): string[] {
  return mit.filter((id) => ohne.includes(id));
}

export type RecipeRouteSearch = RecipeSearch & { ignoriert?: RecipeSearchParam[] };

/**
 * The route's search: the parameters plus `ignoriert`, the ones the URL
 * carried but the schema dropped. The router rewrites the URL to what this
 * returns, so the notice about them has to travel in the URL itself; the page
 * shows it once and then removes it. A parameter the URL holds validly is
 * never listed, whatever a hand-made `ignoriert` claims.
 */
export function validateRecipeSearch(raw: Record<string, unknown>): RecipeRouteSearch {
  const search = recipeSearchSchema.parse(raw);
  const earlier = z.array(z.enum(PARAMS)).optional().catch(undefined).parse(raw.ignoriert);
  const ignoriert = [...new Set([...(earlier ?? []), ...droppedSearchParams(raw, search)])].filter((param) => search[param] === undefined);
  // Always set, also to undefined: the router merges the raw URL under what this returns.
  return { ...search, ignoriert: ignoriert.length > 0 ? ignoriert : undefined };
}

/**
 * `search` without a category or tags that do not exist, and with those
 * parameters added to `ignoriert`; null when everything exists.
 */
export function withoutUnknownTaxonomy(
  search: RecipeRouteSearch,
  known: { categorySlugs: string[]; tagSlugs: string[] },
): RecipeRouteSearch | null {
  const kategorie = search.kategorie && known.categorySlugs.includes(search.kategorie) ? search.kategorie : undefined;
  const tags = search.tags?.filter((slug) => known.tagSlugs.includes(slug));
  const dropped: RecipeSearchParam[] = [
    ...(kategorie !== search.kategorie ? (['kategorie'] as const) : []),
    ...(tags?.length !== search.tags?.length ? (['tags'] as const) : []),
  ];
  if (dropped.length === 0) return null;
  return {
    ...search,
    kategorie,
    tags: tags?.length ? tags : undefined,
    ignoriert: [...new Set([...(search.ignoriert ?? []), ...dropped])],
  };
}
