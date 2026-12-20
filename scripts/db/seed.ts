/**
 * Brings the default categories, the starter ingredient catalogue and the
 * placeholder pages into the database. Safe to run any number of times; see
 * `seedCatalog` and `seedPages`.
 *
 *   bun run db:seed
 *
 * Its messages are German, for the operator. Needs the app's environment.
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { z } from 'zod';
import type { SeedIngredient } from '../../src/db/queries/seed';
import { AISLES, COUNT_UNITS } from '../../src/libs/kitchen';
import { PAGE_SLUGS, type PageSlug } from '../../src/schemas/page-schema';

const SEED_DIR = resolve(import.meta.dirname, '../../src/db/seed');

const categoriesSchema = z.array(z.string().trim().min(1));

const ingredientsSchema = z.array(
  z.strictObject({
    name: z.string().trim().min(1),
    aisle: z.enum(AISLES),
    densityGPerMl: z.number().positive().optional(),
    unitWeights: z.partialRecord(z.enum(COUNT_UNITS), z.number().positive()).optional(),
    per100g: z
      .strictObject({ kcal: z.number().min(0), protein: z.number().min(0), fat: z.number().min(0), carbs: z.number().min(0) })
      .optional(),
    fdcId: z.number().int().positive().optional(),
  }) satisfies z.ZodType<SeedIngredient>,
);

const PAGE_TITLES: Record<PageSlug, string> = { 'ueber-mich': 'Über mich', impressum: 'Impressum', datenschutz: 'Datenschutz' };

function readJson(file: string): unknown {
  return JSON.parse(readFileSync(resolve(SEED_DIR, file), 'utf8'));
}

/** The placeholder of each page, from `src/db/seed/pages/<slug>.md`. */
function readPages() {
  return PAGE_SLUGS.map((slug) => ({
    slug,
    title: PAGE_TITLES[slug],
    bodyMarkdown: readFileSync(resolve(SEED_DIR, 'pages', `${slug}.md`), 'utf8'),
  }));
}

async function main() {
  const categories = categoriesSchema.parse(readJson('categories.json'));
  const ingredients = ingredientsSchema.parse(readJson('ingredients.json'));
  const { seedCatalog, seedPages } = await import('../../src/db/queries/seed');
  const report = await seedCatalog(categories, ingredients);
  const pagesAdded = await seedPages(readPages());
  console.log(
    `✔ Seed: ${report.categoriesAdded} Kategorien neu, ${report.ingredientsAdded} Zutaten neu, ` +
      `${report.ingredientsUpdated} aktualisiert, ${report.ingredientsLeftAlone} von der Autorin geändert, gelöscht oder umbenannt und übersprungen, ` +
      `${pagesAdded} Seiten mit Platzhalter neu.`,
  );
  process.exit(0);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
