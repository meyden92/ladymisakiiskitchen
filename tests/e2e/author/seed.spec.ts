import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { expect } from '@playwright/test';
import { eq, inArray, sql } from 'drizzle-orm';
import { z } from 'zod';
import { category, ingredient } from '../../../src/db/schema';
import type { TestDb } from '../fixtures/db';
import { test } from '../fixtures/test';

function readSeed(file: string): unknown {
  return JSON.parse(readFileSync(new URL(`../../../src/db/seed/${file}`, import.meta.url), 'utf8'));
}

/** How often each name occurs, case ignored; other specs' rows are outside `names`. */
async function occurrences(db: TestDb, table: typeof ingredient | typeof category, names: string[]): Promise<Record<string, number>> {
  const folded = sql<string>`lower(${table.name})`;
  const rows = await db.select({ name: folded, n: sql<number>`count(*)::int` }).from(table).where(inArray(folded, names)).groupBy(folded);
  return Object.fromEntries(rows.map((row) => [row.name, row.n]));
}

// The runner seeded the stack once already; this run is the second. The
// seeded rows changed here are reserved for this spec.
test('db:seed run again adds no duplicates and leaves the author’s changes alone', async ({ stack, db }) => {
  const ingredientNames = z
    .array(z.object({ name: z.string() }))
    .parse(readSeed('ingredients.json'))
    .map(({ name }) => name.toLowerCase());
  const categoryNames = z
    .array(z.string())
    .parse(readSeed('categories.json'))
    .map((name) => name.toLowerCase());
  // The author's edits, as her screens store them.
  await db.update(ingredient).set({ aisle: 'other', densityGPerMl: 9, source: 'manual' }).where(eq(ingredient.name, 'Zimt'));
  await db.update(ingredient).set({ name: 'Waldhonig', source: 'manual' }).where(eq(ingredient.name, 'Honig'));
  // Deleted, or merged into another ingredient, which deletes it as well.
  await db.delete(ingredient).where(eq(ingredient.name, 'Orangensaft'));
  await db.update(category).set({ name: 'Drinks', slug: 'drinks' }).where(eq(category.name, 'Getränk'));
  await db.delete(category).where(eq(category.name, 'Snack'));
  const gone = new Set(['honig', 'orangensaft', 'getränk', 'snack']);
  const onceExcept = (names: string[]) => Object.fromEntries(names.filter((name) => !gone.has(name)).map((name) => [name, 1]));

  const result = spawnSync('docker', ['exec', stack.E2E_APP_CONTAINER, 'bun', 'run', 'db:seed'], { encoding: 'utf8' });

  expect(result.status, result.stderr).toBe(0);
  expect(await occurrences(db, ingredient, ingredientNames)).toEqual(onceExcept(ingredientNames));
  expect(await occurrences(db, category, categoryNames)).toEqual(onceExcept(categoryNames));
  expect(
    await db
      .select({ aisle: ingredient.aisle, densityGPerMl: ingredient.densityGPerMl, source: ingredient.source })
      .from(ingredient)
      .where(eq(ingredient.name, 'Zimt')),
  ).toEqual([{ aisle: 'other', densityGPerMl: 9, source: 'manual' }]);
});
