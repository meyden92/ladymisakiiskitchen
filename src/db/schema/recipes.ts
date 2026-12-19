import { sql } from 'drizzle-orm';
import { check, index, integer, numeric, pgTable, primaryKey, text, timestamp } from 'drizzle-orm/pg-core';
import { UNITS, type Unit } from '../../libs/kitchen';
import { DIFFICULTIES, type Difficulty, RECIPE_STATUSES, type RecipeStatus } from '../../libs/recipe';
import { category, ingredient, literalList, tag } from './catalog';

/** Recipes and their photos (ADR 0002, ADR 0003). */

/** An uploaded photo. Its objects live under `images/<id>/` in the media bucket. */
export const image = pgTable('image', {
  id: text('id').primaryKey(),
  originalKey: text('original_key').notNull(),
  width: integer('width').notNull(),
  height: integer('height').notNull(),
  /** The widths of the `w<width>.webp` variants, ascending. */
  variantWidths: integer('variant_widths').array().notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
});

export const recipe = pgTable(
  'recipe',
  {
    id: text('id').primaryKey(),
    slug: text('slug').notNull().unique(),
    title: text('title').notNull(),
    summary: text('summary').notNull(),
    coverImageId: text('cover_image_id').references(() => image.id, { onDelete: 'set null' }),
    baseServings: integer('base_servings').notNull(),
    prepMinutes: integer('prep_minutes'),
    cookMinutes: integer('cook_minutes'),
    restMinutes: integer('rest_minutes'),
    difficulty: text('difficulty').$type<Difficulty>().notNull(),
    categoryId: text('category_id')
      .notNull()
      .references(() => category.id, { onDelete: 'restrict' }),
    status: text('status').$type<RecipeStatus>().notNull().default('draft'),
    publishedAt: timestamp('published_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    check('recipe_base_servings_check', sql`${t.baseServings} > 0`),
    check('recipe_minutes_check', sql`${t.prepMinutes} >= 0 and ${t.cookMinutes} >= 0 and ${t.restMinutes} >= 0`),
    check('recipe_difficulty_check', sql`${t.difficulty} in (${literalList(DIFFICULTIES)})`),
    check('recipe_status_check', sql`${t.status} in (${literalList(RECIPE_STATUSES)})`),
    index('recipe_category_id_idx').on(t.categoryId),
  ],
);

export const recipeTag = pgTable(
  'recipe_tag',
  {
    recipeId: text('recipe_id')
      .notNull()
      .references(() => recipe.id, { onDelete: 'cascade' }),
    tagId: text('tag_id')
      .notNull()
      .references(() => tag.id, { onDelete: 'cascade' }),
  },
  (t) => [primaryKey({ columns: [t.recipeId, t.tagId] }), index('recipe_tag_tag_id_idx').on(t.tagId)],
);

export const ingredientGroup = pgTable(
  'ingredient_group',
  {
    id: text('id').primaryKey(),
    recipeId: text('recipe_id')
      .notNull()
      .references(() => recipe.id, { onDelete: 'cascade' }),
    /** Null for the unnamed group of a recipe without sections. */
    name: text('name'),
    position: integer('position').notNull(),
  },
  (t) => [index('ingredient_group_recipe_id_idx').on(t.recipeId)],
);

export const recipeIngredient = pgTable(
  'recipe_ingredient',
  {
    id: text('id').primaryKey(),
    groupId: text('group_id')
      .notNull()
      .references(() => ingredientGroup.id, { onDelete: 'cascade' }),
    ingredientId: text('ingredient_id')
      .notNull()
      .references(() => ingredient.id, { onDelete: 'restrict' }),
    /** Null together with `unit`: "nach Geschmack". */
    amount: numeric('amount', { mode: 'number' }),
    unit: text('unit').$type<Unit>(),
    note: text('note'),
    position: integer('position').notNull(),
  },
  (t) => [
    check('recipe_ingredient_amount_check', sql`${t.amount} > 0`),
    check('recipe_ingredient_unit_check', sql`${t.unit} in (${literalList(UNITS)})`),
    check('recipe_ingredient_quantity_check', sql`(${t.amount} is null) = (${t.unit} is null)`),
    index('recipe_ingredient_group_id_idx').on(t.groupId),
    index('recipe_ingredient_ingredient_id_idx').on(t.ingredientId),
  ],
);

export const recipeStep = pgTable(
  'recipe_step',
  {
    id: text('id').primaryKey(),
    recipeId: text('recipe_id')
      .notNull()
      .references(() => recipe.id, { onDelete: 'cascade' }),
    position: integer('position').notNull(),
    text: text('text').notNull(),
    imageId: text('image_id').references(() => image.id, { onDelete: 'set null' }),
  },
  (t) => [index('recipe_step_recipe_id_idx').on(t.recipeId)],
);
