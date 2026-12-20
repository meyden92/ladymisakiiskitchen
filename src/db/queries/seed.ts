import { eq, sql } from 'drizzle-orm';
import type { IngredientInput } from '@/schemas/catalog-schema';
import type { PageSlug } from '@/schemas/page-schema';
import { db, type Tx } from '../client';
import { category, ingredient, page, type SeedKind, seedEntry } from '../schema';
import { detailColumns, replaceUnitWeights } from './ingredients';
import { saveCategoryEntry } from './taxonomy';

/** One entry of `src/db/seed/ingredients.json`. */
export type SeedIngredient = Pick<IngredientInput, 'name' | 'aisle'> & {
  densityGPerMl?: number;
  unitWeights?: IngredientInput['unitWeights'];
  per100g?: NonNullable<IngredientInput['per100g']>;
  fdcId?: number;
};

export type SeedReport = { categoriesAdded: number; ingredientsAdded: number; ingredientsUpdated: number; ingredientsLeftAlone: number };

/** Records the entry as applied; true when it was applied before. */
async function markApplied(kind: SeedKind, name: string, tx: Tx): Promise<boolean> {
  const inserted = await tx
    .insert(seedEntry)
    .values({ kind, name: name.toLowerCase() })
    .onConflictDoNothing()
    .returning({ name: seedEntry.name });
  return inserted.length === 0;
}

/**
 * Brings the default categories and the starter catalogue into the database,
 * matched by name (ignoring case), so running it again changes nothing.
 *
 * Each entry is inserted at most once in the database's life (`seed_entry`
 * remembers it): an entry the author deleted, merged away or renamed is not
 * brought back. Later runs only refresh a seeded ingredient still under its
 * seeded name and never one the author changed (`source = 'manual'`).
 * Missing categories are appended to the order; existing ones stay as the
 * author arranged them.
 */
export async function seedCatalog(categoryNames: string[], ingredients: SeedIngredient[]): Promise<SeedReport> {
  return db.transaction(async (tx) => {
    const report: SeedReport = { categoriesAdded: 0, ingredientsAdded: 0, ingredientsUpdated: 0, ingredientsLeftAlone: 0 };

    for (const name of categoryNames) {
      const appliedBefore = await markApplied('category', name, tx);
      if (appliedBefore) continue;
      const [existing] = await tx
        .select({ id: category.id })
        .from(category)
        .where(eq(sql`lower(${category.name})`, name.toLowerCase()));
      if (existing) continue;
      await saveCategoryEntry({ name }, tx);
      report.categoriesAdded++;
    }

    for (const entry of ingredients) {
      const columns = {
        name: entry.name,
        aisle: entry.aisle,
        fdcId: entry.fdcId ?? null,
        source: 'usda' as const,
        ...detailColumns(entry),
      };
      const appliedBefore = await markApplied('ingredient', entry.name, tx);
      const [existing] = await tx
        .select({ id: ingredient.id, source: ingredient.source })
        .from(ingredient)
        .where(eq(sql`lower(${ingredient.name})`, entry.name.toLowerCase()));

      if (existing?.source === 'manual' || (!existing && appliedBefore)) {
        report.ingredientsLeftAlone++;
        continue;
      }
      const id = existing?.id ?? crypto.randomUUID();
      if (existing) {
        await tx
          .update(ingredient)
          .set({ ...columns, updatedAt: new Date() })
          .where(eq(ingredient.id, id));
        report.ingredientsUpdated++;
      } else {
        await tx.insert(ingredient).values({ id, ...columns });
        report.ingredientsAdded++;
      }
      await replaceUnitWeights(id, entry.unitWeights ?? {}, tx);
    }

    return report;
  });
}

/**
 * Creates each page the database does not have yet, with its placeholder text.
 * An existing page is never touched: its text is the author's. Returns how
 * many it created.
 */
export async function seedPages(pages: { slug: PageSlug; title: string; bodyMarkdown: string }[]): Promise<number> {
  const inserted = await db.insert(page).values(pages).onConflictDoNothing().returning({ slug: page.slug });
  return inserted.length;
}
