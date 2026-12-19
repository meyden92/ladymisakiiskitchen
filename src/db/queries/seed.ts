import { eq, sql } from 'drizzle-orm';
import type { IngredientInput } from '@/schemas/catalog-schema';
import { db } from '../client';
import { category, ingredient } from '../schema';
import { detailColumns, replaceUnitWeights } from './ingredients';
import { saveCategoryEntry } from './taxonomy';

/** One entry of `src/db/seed/ingredients.json`. */
export type SeedIngredient = Pick<IngredientInput, 'name' | 'aisle'> & {
  densityGPerMl?: number;
  unitWeights?: IngredientInput['unitWeights'];
  per100g?: NonNullable<IngredientInput['per100g']>;
  fdcId?: number;
};

export type SeedReport = { categoriesAdded: number; ingredientsAdded: number; ingredientsUpdated: number; ingredientsKeptManual: number };

/**
 * Brings the default categories and the starter catalogue into the database,
 * matched by name (ignoring case), so running it again changes nothing.
 * Missing categories are appended to the order; existing ones stay as the
 * author arranged them. A seeded ingredient is refreshed from the file; one
 * the author changed (`source = 'manual'`) is never touched.
 */
export async function seedCatalog(categoryNames: string[], ingredients: SeedIngredient[]): Promise<SeedReport> {
  return db.transaction(async (tx) => {
    const report: SeedReport = { categoriesAdded: 0, ingredientsAdded: 0, ingredientsUpdated: 0, ingredientsKeptManual: 0 };

    for (const name of categoryNames) {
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
      const [existing] = await tx
        .select({ id: ingredient.id, source: ingredient.source })
        .from(ingredient)
        .where(eq(sql`lower(${ingredient.name})`, entry.name.toLowerCase()));

      if (existing?.source === 'manual') {
        report.ingredientsKeptManual++;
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
