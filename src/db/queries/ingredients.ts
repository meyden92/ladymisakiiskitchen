import { and, asc, count, countDistinct, eq, inArray, ne, type SQL, sql } from 'drizzle-orm';
import { UserFacingError } from '@/libs/errors';
import type { Aisle, CountUnit, IngredientFacts } from '@/libs/kitchen';
import { type PageWindow, pageWindow } from '@/libs/paging';
import type { IngredientInput } from '@/schemas/catalog-schema';
import { type Db, db, type Tx } from '../client';
import { ingredient, ingredientGroup, ingredientUnitWeight, recipe, recipeIngredient, shoppingListCheck } from '../schema';
import { lockRatingStats } from './locks';

export const INGREDIENTS_PAGE_SIZE = 25;
const SUGGESTION_LIMIT = 10;

/** Lower case with umlauts spelled out, so "kaese", "Käse" and "KÄSE" meet. `foldText` is the same rule in SQL. */
function foldText(text: string): string {
  return text.toLowerCase().replaceAll('ä', 'ae').replaceAll('ö', 'oe').replaceAll('ü', 'ue').replaceAll('ß', 'ss');
}

const foldedName = sql`replace(replace(replace(replace(lower(${ingredient.name}), 'ä', 'ae'), 'ö', 'oe'), 'ü', 'ue'), 'ß', 'ss')`;

/** `q` folded and with LIKE's wildcards escaped, ready to be wrapped in `%`. */
function likeTerm(q: string): string {
  return foldText(q).replace(/[\\%_]/g, (char) => `\\${char}`);
}

function nameContains(q: string): SQL {
  return sql`${foldedName} like ${`%${likeTerm(q)}%`}`;
}

/** Catalogue matches for `q`: names starting with it before names merely containing it, then alphabetical. */
export async function searchIngredients(q: string, limit = SUGGESTION_LIMIT): Promise<{ id: string; name: string; aisle: Aisle }[]> {
  if (q.trim() === '') return [];
  return db
    .select({ id: ingredient.id, name: ingredient.name, aisle: ingredient.aisle })
    .from(ingredient)
    .where(nameContains(q))
    .orderBy(sql`${foldedName} like ${`${likeTerm(q)}%`} desc`, asc(foldedName))
    .limit(limit);
}

/** The Küchenrechner's view of each ingredient in `ids`; unknown ids are missing from the map. */
export async function getIngredientFacts(ids: string[], handle: Db | Tx = db): Promise<Map<string, IngredientFacts>> {
  if (ids.length === 0) return new Map();
  const [rows, weights] = await Promise.all([
    handle.select().from(ingredient).where(inArray(ingredient.id, ids)),
    handle.select().from(ingredientUnitWeight).where(inArray(ingredientUnitWeight.ingredientId, ids)),
  ]);
  const facts = new Map<string, IngredientFacts>();
  for (const row of rows) {
    const { kcalPer100g: kcal, proteinGPer100g: protein, fatGPer100g: fat, carbsGPer100g: carbs } = row;
    facts.set(row.id, {
      id: row.id,
      name: row.name,
      aisle: row.aisle,
      densityGPerMl: row.densityGPerMl,
      unitWeights: {},
      per100g: kcal !== null && protein !== null && fat !== null && carbs !== null ? { kcal, protein, fat, carbs } : null,
    });
  }
  for (const weight of weights) {
    const entry = facts.get(weight.ingredientId);
    if (entry) entry.unitWeights[weight.unit] = weight.grams;
  }
  return facts;
}

export type IngredientListRow = { id: string; name: string; aisle: Aisle; usageCount: number; hasNutrition: boolean };

/** One page of the catalogue for the author's table, filtered like `searchIngredients` but alphabetical. */
/** One page of the catalogue; a page past the last answers the last, `page` says which. */
export async function listIngredientsPage({
  q,
  page,
}: {
  q: string;
  page: number;
}): Promise<{ rows: IngredientListRow[]; total: number } & PageWindow> {
  const where = q.trim() === '' ? undefined : nameContains(q);
  const [totals] = await db.select({ total: count() }).from(ingredient).where(where);
  const total = totals?.total ?? 0;
  const window = pageWindow(page, total, INGREDIENTS_PAGE_SIZE);
  const rows = await db
    .select({ id: ingredient.id, name: ingredient.name, aisle: ingredient.aisle, kcal: ingredient.kcalPer100g })
    .from(ingredient)
    .where(where)
    .orderBy(asc(foldedName))
    .limit(INGREDIENTS_PAGE_SIZE)
    .offset(window.offset);
  const usage = await countRecipesUsingIngredients(rows.map((row) => row.id));
  return {
    rows: rows.map(({ kcal, ...row }) => ({ ...row, usageCount: usage.get(row.id) ?? 0, hasNutrition: kcal !== null })),
    total,
    ...window,
  };
}

// --- recipe usage ---------------------------------------------------------------

/** The recipes in which the ingredient occurs, alphabetical. */
export async function getIngredientUsage(id: string, handle: Db | Tx = db): Promise<{ recipeId: string; title: string }[]> {
  return handle
    .selectDistinct({ recipeId: recipe.id, title: recipe.title })
    .from(recipeIngredient)
    .innerJoin(ingredientGroup, eq(ingredientGroup.id, recipeIngredient.groupId))
    .innerJoin(recipe, eq(recipe.id, ingredientGroup.recipeId))
    .where(eq(recipeIngredient.ingredientId, id))
    .orderBy(asc(recipe.title));
}

/** How many recipes use each of `ids`; ids without recipes are missing. */
async function countRecipesUsingIngredients(ids: string[]): Promise<Map<string, number>> {
  if (ids.length === 0) return new Map();
  const rows = await db
    .select({ ingredientId: recipeIngredient.ingredientId, total: countDistinct(ingredientGroup.recipeId) })
    .from(recipeIngredient)
    .innerJoin(ingredientGroup, eq(ingredientGroup.id, recipeIngredient.groupId))
    .where(inArray(recipeIngredient.ingredientId, ids))
    .groupBy(recipeIngredient.ingredientId);
  return new Map(rows.map((row) => [row.ingredientId, row.total]));
}

/** The ids of every recipe that uses any of `ids`. */
async function recipeIdsUsingIngredients(ids: string[], handle: Db | Tx): Promise<string[]> {
  const rows = await handle
    .selectDistinct({ recipeId: ingredientGroup.recipeId })
    .from(recipeIngredient)
    .innerJoin(ingredientGroup, eq(ingredientGroup.id, recipeIngredient.groupId))
    .where(inArray(recipeIngredient.ingredientId, ids));
  return rows.map((row) => row.recipeId);
}

type AfterIngredientsChanged = (tx: Tx, info: { ingredientIds: string[]; recipeIds: string[] }) => Promise<void>;

const afterIngredientsChangedHooks: AfterIngredientsChanged[] = [];

/**
 * Runs `fn` inside the transaction of every rename and merge, after the
 * change. `recipeIds` are the recipes that used the changed ingredients,
 * collected before the change. The transaction holds `lockRatingStats`, so
 * `fn` may rewrite several recipe rows.
 */
export function registerAfterIngredientsChanged(fn: AfterIngredientsChanged): void {
  afterIngredientsChangedHooks.push(fn);
}

async function runAfterIngredientsChanged(tx: Tx, info: { ingredientIds: string[]; recipeIds: string[] }): Promise<void> {
  for (const hook of afterIngredientsChangedHooks) await hook(tx, info);
}

async function assertNameFree(name: string, exceptId: string | null, handle: Db | Tx): Promise<void> {
  const sameName = eq(sql`lower(${ingredient.name})`, name.toLowerCase());
  const [clash] = await handle
    .select({ id: ingredient.id })
    .from(ingredient)
    .where(exceptId ? and(sameName, ne(ingredient.id, exceptId)) : sameName);
  if (clash) throw new UserFacingError(`Die Zutat „${name}“ gibt es schon.`);
}

/** The stored columns of an ingredient's optional values; whatever is missing is stored as unknown. */
export function detailColumns(input: Partial<IngredientInput>) {
  return {
    densityGPerMl: input.densityGPerMl ?? null,
    kcalPer100g: input.per100g?.kcal ?? null,
    proteinGPer100g: input.per100g?.protein ?? null,
    fatGPer100g: input.per100g?.fat ?? null,
    carbsGPer100g: input.per100g?.carbs ?? null,
  };
}

/** Makes `unitWeights` the ingredient's complete set of weights per piece. */
export async function replaceUnitWeights(id: string, unitWeights: Partial<Record<CountUnit, number>>, tx: Tx): Promise<void> {
  await tx.delete(ingredientUnitWeight).where(eq(ingredientUnitWeight.ingredientId, id));
  const rows = Object.entries(unitWeights).map(([unit, grams]) => ({ ingredientId: id, unit: unit as CountUnit, grams })); // as: Object.entries loses the key union of a Partial<Record<CountUnit, …>>
  if (rows.length > 0) await tx.insert(ingredientUnitWeight).values(rows);
}

/**
 * Adds an ingredient the author typed. The recipe editor passes only name and
 * aisle; the catalogue page passes everything.
 */
export async function insertIngredient(
  input: Pick<IngredientInput, 'name' | 'aisle'> & Partial<IngredientInput>,
  handle: Db | Tx = db,
): Promise<{ id: string }> {
  return handle.transaction(async (tx) => {
    await assertNameFree(input.name, null, tx);
    const id = crypto.randomUUID();
    await tx.insert(ingredient).values({ id, name: input.name, aisle: input.aisle, source: 'manual', ...detailColumns(input) });
    await replaceUnitWeights(id, input.unitWeights ?? {}, tx);
    return { id };
  });
}

/** Replaces an ingredient's values. The row counts as the author's from now on, so `db:seed` leaves it alone. */
export async function updateIngredientDetails(id: string, input: IngredientInput, handle: Db | Tx = db): Promise<void> {
  await handle.transaction(async (tx) => {
    // A rename rewrites the search documents of the recipes using it (the hooks).
    await lockRatingStats(tx);
    const [current] = await tx.select({ name: ingredient.name }).from(ingredient).where(eq(ingredient.id, id));
    if (!current) throw new UserFacingError('Diese Zutat gibt es nicht mehr.', 404);
    await assertNameFree(input.name, id, tx);
    const renamed = current.name !== input.name;
    const recipeIds = renamed ? await recipeIdsUsingIngredients([id], tx) : [];
    await tx
      .update(ingredient)
      .set({ name: input.name, aisle: input.aisle, source: 'manual', updatedAt: new Date(), ...detailColumns(input) })
      .where(eq(ingredient.id, id));
    await replaceUnitWeights(id, input.unitWeights, tx);
    if (renamed) await runAfterIngredientsChanged(tx, { ingredientIds: [id], recipeIds });
  });
}

/**
 * Folds `removeId` into `keepId` and deletes it. Every recipe ingredient moves
 * over; a recipe that already uses `keepId` keeps both lines, which the
 * Küchenrechner adds up. Ticks on the Einkaufsliste move over too; a member
 * who ticked both keeps the one on `keepId`.
 */
export async function mergeIngredientRecords(keepId: string, removeId: string, handle: Db | Tx = db): Promise<void> {
  await handle.transaction(async (tx) => {
    await lockRatingStats(tx);
    const found = await tx
      .select({ id: ingredient.id })
      .from(ingredient)
      .where(inArray(ingredient.id, [keepId, removeId]));
    if (found.length !== 2) throw new UserFacingError('Eine der beiden Zutaten gibt es nicht mehr.', 404);
    const recipeIds = await recipeIdsUsingIngredients([removeId], tx);
    await tx.update(recipeIngredient).set({ ingredientId: keepId }).where(eq(recipeIngredient.ingredientId, removeId));
    await tx
      .delete(shoppingListCheck)
      .where(
        and(
          eq(shoppingListCheck.lineKey, removeId),
          inArray(
            shoppingListCheck.userId,
            tx.select({ userId: shoppingListCheck.userId }).from(shoppingListCheck).where(eq(shoppingListCheck.lineKey, keepId)),
          ),
        ),
      );
    await tx.update(shoppingListCheck).set({ lineKey: keepId }).where(eq(shoppingListCheck.lineKey, removeId));
    await tx.delete(ingredient).where(eq(ingredient.id, removeId));
    await runAfterIngredientsChanged(tx, { ingredientIds: [keepId, removeId], recipeIds });
  });
}

/** Deletes an ingredient no recipe uses; refuses with the recipes' titles otherwise. */
export async function removeIngredient(id: string, handle: Db | Tx = db): Promise<void> {
  await handle.transaction(async (tx) => {
    const usage = await getIngredientUsage(id, tx);
    if (usage.length > 0) {
      throw new UserFacingError(
        `Diese Zutat steckt noch in ${usage.length === 1 ? 'diesem Rezept' : 'diesen Rezepten'}: ${usage.map((recipe) => recipe.title).join(', ')}.`,
      );
    }
    await tx.delete(ingredient).where(eq(ingredient.id, id));
  });
}
