import { and, asc, eq, ne, sql } from 'drizzle-orm';
import { UserFacingError } from '@/libs/errors';
import { deleteOrphanedImageObjects } from '@/libs/image-store';
import { slugify, uniqueSlug } from '@/libs/slug';
import { type Db, db, type Tx } from '../client';
import { category, recipe, recipeTag, tag } from '../schema';
import { deleteImageRows } from './images';
import { lockRatingStats } from './locks';
import { assertNameFree, stillUsedError } from './names';

export type TaxonomyEntry = { id: string; name: string; slug: string };

/** A category as lists show it, with its Kategoriebild if it has one. */
export type CategoryEntry = TaxonomyEntry & { imageId: string | null };

type NamedTable = typeof category | typeof tag;

/** A free slug for `name` in `table`, ignoring the row `exceptId` (its own current slug). */
function freeSlug(table: NamedTable, name: string, fallback: string, exceptId: string | undefined, tx: Tx): Promise<string> {
  return uniqueSlug(slugify(name), fallback, async (slug) => {
    const sameSlug = eq(table.slug, slug);
    const [row] = await tx
      .select({ id: table.id })
      .from(table)
      .where(exceptId ? and(sameSlug, ne(table.id, exceptId)) : sameSlug);
    return row !== undefined;
  });
}

// --- recipe usage ---------------------------------------------------------------

/** The recipes filed under the category, alphabetical. */
export async function getCategoryUsage(id: string, handle: Db | Tx = db): Promise<{ recipeId: string; title: string }[]> {
  return handle
    .select({ recipeId: recipe.id, title: recipe.title })
    .from(recipe)
    .where(eq(recipe.categoryId, id))
    .orderBy(asc(recipe.title));
}

/** The ids of every recipe that carries the tag. */
async function recipeIdsWithTag(id: string, handle: Db | Tx): Promise<string[]> {
  const rows = await handle.select({ recipeId: recipeTag.recipeId }).from(recipeTag).where(eq(recipeTag.tagId, id));
  return rows.map((row) => row.recipeId);
}

// --- categories ---------------------------------------------------------------

/** Every category in the author's order. */
export async function listCategoryEntries(): Promise<CategoryEntry[]> {
  return db
    .select({ id: category.id, name: category.name, slug: category.slug, imageId: category.imageId })
    .from(category)
    .orderBy(asc(category.position));
}

const CATEGORY_GONE = 'Diese Kategorie gibt es nicht mehr.';

/**
 * Makes `imageId` (or none) the category's Kategoriebild and deletes the one it
 * had before. When the category is gone meanwhile, the new photo is deleted
 * instead and the call refuses.
 */
export async function replaceCategoryImage(id: string, imageId: string | null): Promise<void> {
  const { gone, replaced } = await db.transaction(async (tx) => {
    const [row] = await tx.select({ imageId: category.imageId }).from(category).where(eq(category.id, id)).for('update');
    if (!row) return { gone: true, replaced: await deleteImageRows(imageId ? [imageId] : [], tx) };
    await tx.update(category).set({ imageId }).where(eq(category.id, id));
    return { gone: false, replaced: await deleteImageRows(row.imageId ? [row.imageId] : [], tx) };
  });
  await deleteOrphanedImageObjects(replaced, 'replaceCategoryImage');
  if (gone) throw new UserFacingError(CATEGORY_GONE, 404);
}

/** Creates a category at the end of the order, or renames one; the slug follows the name. */
export async function saveCategoryEntry(input: { id?: string; name: string }, handle: Db | Tx = db): Promise<TaxonomyEntry> {
  return handle.transaction(async (tx) => {
    await assertNameFree(category, input.name, input.id, tx, 'Die Kategorie');
    const slug = await freeSlug(category, input.name, 'kategorie', input.id, tx);
    if (input.id) {
      const [row] = await tx
        .update(category)
        .set({ name: input.name, slug })
        .where(eq(category.id, input.id))
        .returning({ id: category.id });
      if (!row) throw new UserFacingError(CATEGORY_GONE, 404);
      return { id: row.id, name: input.name, slug };
    }
    const id = crypto.randomUUID();
    await tx.insert(category).values({
      id,
      name: input.name,
      slug,
      position: sql`(select coalesce(max(${category.position}), -1) + 1 from ${category})`,
    });
    return { id, name: input.name, slug };
  });
}

/**
 * Stores `ids` as the new order: they take positions 0, 1, … in that order,
 * and categories the list misses (created or moved meanwhile in another tab)
 * follow in their previous order, so no two categories share a position.
 */
export async function reorderCategoryEntries(ids: string[], handle: Db | Tx = db): Promise<void> {
  await handle.transaction(async (tx) => {
    // Locked, so a concurrent reorder waits and then orders what this one stored.
    const current = await tx.select({ id: category.id }).from(category).orderBy(asc(category.position), asc(category.id)).for('update');
    const existing = new Set(current.map((row) => row.id));
    const listed = new Set(ids);
    const order = [...[...listed].filter((id) => existing.has(id)), ...current.map((row) => row.id).filter((id) => !listed.has(id))];
    for (const [position, id] of order.entries()) await tx.update(category).set({ position }).where(eq(category.id, id));
  });
}

/** Deletes a category no recipe uses, with its Kategoriebild; refuses with the recipes' titles otherwise. */
export async function removeCategory(id: string): Promise<void> {
  // Its own transaction: the photo objects go only once the deletion is committed.
  const removed = await db.transaction(async (tx) => {
    const usage = await getCategoryUsage(id, tx);
    if (usage.length > 0) throw stillUsedError(usage, (one) => `Diese Kategorie hat noch ${one ? 'dieses Rezept' : 'diese Rezepte'}`);
    const [row] = await tx.delete(category).where(eq(category.id, id)).returning({ imageId: category.imageId });
    return deleteImageRows(row?.imageId ? [row.imageId] : [], tx);
  });
  await deleteOrphanedImageObjects(removed, 'removeCategory');
}

// --- tags ---------------------------------------------------------------------

type AfterTagsChanged = (tx: Tx, info: { tagIds: string[]; recipeIds: string[] }) => Promise<void>;

const afterTagsChangedHooks: AfterTagsChanged[] = [];

/**
 * Runs `fn` inside the transaction of every tag rename and deletion, after the
 * change. `recipeIds` are the recipes that carried the tag, collected before
 * the change: after a deletion the tag's assignments are gone. The
 * transaction holds `lockRatingStats`, so `fn` may rewrite several recipe rows.
 */
export function registerAfterTagsChanged(fn: AfterTagsChanged): void {
  afterTagsChangedHooks.push(fn);
}

async function runAfterTagsChanged(tx: Tx, info: { tagIds: string[]; recipeIds: string[] }): Promise<void> {
  for (const hook of afterTagsChangedHooks) await hook(tx, info);
}

/** Every tag, alphabetical. */
export async function listTagEntries(): Promise<TaxonomyEntry[]> {
  return db
    .select({ id: tag.id, name: tag.name, slug: tag.slug })
    .from(tag)
    .orderBy(asc(sql`lower(${tag.name})`));
}

/** Creates a tag, or renames one; the slug follows the name. */
export async function saveTagEntry(input: { id?: string; name: string }, handle: Db | Tx = db): Promise<TaxonomyEntry> {
  return handle.transaction(async (tx) => {
    // A rename rewrites the search documents of the recipes carrying it (the hooks).
    await lockRatingStats(tx);
    await assertNameFree(tag, input.name, input.id, tx, 'Den Tag');
    const slug = await freeSlug(tag, input.name, 'tag', input.id, tx);
    if (!input.id) {
      const id = crypto.randomUUID();
      await tx.insert(tag).values({ id, name: input.name, slug });
      return { id, name: input.name, slug };
    }
    const recipeIds = await recipeIdsWithTag(input.id, tx);
    const [row] = await tx.update(tag).set({ name: input.name, slug }).where(eq(tag.id, input.id)).returning({ id: tag.id });
    if (!row) throw new UserFacingError('Diesen Tag gibt es nicht mehr.', 404);
    await runAfterTagsChanged(tx, { tagIds: [row.id], recipeIds });
    return { id: row.id, name: input.name, slug };
  });
}

/** Deletes a tag; its assignments to recipes go with it (`recipe_tag` cascades). */
export async function removeTag(id: string, handle: Db | Tx = db): Promise<void> {
  await handle.transaction(async (tx) => {
    await lockRatingStats(tx);
    const recipeIds = await recipeIdsWithTag(id, tx);
    await tx.delete(tag).where(eq(tag.id, id));
    await runAfterTagsChanged(tx, { tagIds: [id], recipeIds });
  });
}
