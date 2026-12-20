import { sql } from 'drizzle-orm';
import { check, integer, numeric, pgTable, primaryKey, text, timestamp, uniqueIndex } from 'drizzle-orm/pg-core';
import { AISLES, type Aisle, COUNT_UNITS, type CountUnit } from '../../libs/kitchen';
import { image } from './images';

/** The shared ingredient catalogue, categories and tags (ADR 0002). */

export const INGREDIENT_SOURCES = ['usda', 'manual'] as const;
/** `manual` once the author changed a row; `db:seed` never overwrites those. */
export type IngredientSource = (typeof INGREDIENT_SOURCES)[number];

/** A SQL `in (...)` list of fixed literals; the values come from code constants, never from input. */
export function literalList(values: readonly string[]) {
  return sql.raw(values.map((value) => `'${value}'`).join(', '));
}

export const ingredient = pgTable(
  'ingredient',
  {
    id: text('id').primaryKey(),
    name: text('name').notNull(),
    aisle: text('aisle').$type<Aisle>().notNull(),
    densityGPerMl: numeric('density_g_per_ml', { mode: 'number' }),
    kcalPer100g: numeric('kcal_per_100g', { mode: 'number' }),
    proteinGPer100g: numeric('protein_g_per_100g', { mode: 'number' }),
    fatGPer100g: numeric('fat_g_per_100g', { mode: 'number' }),
    carbsGPer100g: numeric('carbs_g_per_100g', { mode: 'number' }),
    source: text('source').$type<IngredientSource>().notNull(),
    fdcId: integer('fdc_id'),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    uniqueIndex('ingredient_name_lower_key').on(sql`lower(${t.name})`),
    check('ingredient_aisle_check', sql`${t.aisle} in (${literalList(AISLES)})`),
    check('ingredient_source_check', sql`${t.source} in (${literalList(INGREDIENT_SOURCES)})`),
    check('ingredient_density_check', sql`${t.densityGPerMl} > 0`),
    check(
      'ingredient_per_100g_check',
      sql`${t.kcalPer100g} >= 0 and ${t.proteinGPer100g} >= 0 and ${t.fatGPer100g} >= 0 and ${t.carbsGPer100g} >= 0`,
    ),
  ],
);

export const ingredientUnitWeight = pgTable(
  'ingredient_unit_weight',
  {
    ingredientId: text('ingredient_id')
      .notNull()
      .references(() => ingredient.id, { onDelete: 'cascade' }),
    unit: text('unit').$type<CountUnit>().notNull(),
    grams: numeric('grams', { mode: 'number' }).notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.ingredientId, t.unit] }),
    check('ingredient_unit_weight_unit_check', sql`${t.unit} in (${literalList(COUNT_UNITS)})`),
    check('ingredient_unit_weight_grams_check', sql`${t.grams} > 0`),
  ],
);

export const category = pgTable(
  'category',
  {
    id: text('id').primaryKey(),
    name: text('name').notNull(),
    slug: text('slug').notNull().unique(),
    position: integer('position').notNull(),
    /** The Kategoriebild that fills the category's circle on the home page. */
    imageId: text('image_id').references(() => image.id, { onDelete: 'set null' }),
  },
  (t) => [uniqueIndex('category_name_lower_key').on(sql`lower(${t.name})`)],
);

export const tag = pgTable(
  'tag',
  {
    id: text('id').primaryKey(),
    name: text('name').notNull(),
    slug: text('slug').notNull().unique(),
  },
  (t) => [uniqueIndex('tag_name_lower_key').on(sql`lower(${t.name})`)],
);

export const SEED_KINDS = ['ingredient', 'category'] as const;
export type SeedKind = (typeof SEED_KINDS)[number];

/**
 * Every seed entry `db:seed` has applied once, by kind and lower-cased name.
 * A recorded entry is never inserted again, so what the author merged away,
 * deleted or renamed stays that way.
 */
export const seedEntry = pgTable(
  'seed_entry',
  {
    kind: text('kind').$type<SeedKind>().notNull(),
    name: text('name').notNull(),
  },
  (t) => [primaryKey({ columns: [t.kind, t.name] }), check('seed_entry_kind_check', sql`${t.kind} in (${literalList(SEED_KINDS)})`)],
);
