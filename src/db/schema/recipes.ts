import { sql } from 'drizzle-orm';
import { check, customType, index, integer, numeric, pgTable, primaryKey, smallint, text, timestamp } from 'drizzle-orm/pg-core';
import { UNITS, type Unit } from '../../libs/kitchen';
import type { Stars } from '../../libs/rating';
import { DIFFICULTIES, type Difficulty, RECIPE_STATUSES, type RecipeStatus } from '../../libs/recipe';
import { NOTE_MAX_LENGTH } from '../../schemas/note-schema';
import { user } from './auth';
import { category, ingredient, literalList, tag } from './catalog';

/** Recipes and their photos (ADR 0002, ADR 0003). */

/** Postgres' `tsvector`; the app only writes it in SQL and matches against it, never reads it as a value. */
const tsvector = customType<{ data: string }>({ dataType: () => 'tsvector' });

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
    /** Bewertung statistics, kept current by `recomputeRatingStats` in the transaction of every change. */
    ratingCount: integer('rating_count').notNull().default(0),
    /** Null while the recipe has no Bewertung. */
    ratingAvg: numeric('rating_avg', { precision: 3, scale: 2, mode: 'number' }),
    popularityScore: numeric('popularity_score', { mode: 'number' }).notNull().default(0),
    /** The full-text index of title, tags, ingredient names and summary, kept current by `refreshSearchDocuments`. */
    searchDocument: tsvector('search_document').notNull().default(sql`''::tsvector`),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    check('recipe_base_servings_check', sql`${t.baseServings} > 0`),
    check('recipe_minutes_check', sql`${t.prepMinutes} >= 0 and ${t.cookMinutes} >= 0 and ${t.restMinutes} >= 0`),
    check('recipe_difficulty_check', sql`${t.difficulty} in (${literalList(DIFFICULTIES)})`),
    check('recipe_status_check', sql`${t.status} in (${literalList(RECIPE_STATUSES)})`),
    index('recipe_category_id_idx').on(t.categoryId),
    index('recipe_popularity_score_idx').on(t.popularityScore),
    index('recipe_status_published_at_idx').on(t.status, t.publishedAt),
    index('recipe_search_document_idx').using('gin', t.searchDocument),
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

/** A member's Bewertung of a recipe; at most one per member and recipe. */
export const rating = pgTable(
  'rating',
  {
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    recipeId: text('recipe_id')
      .notNull()
      .references(() => recipe.id, { onDelete: 'cascade' }),
    stars: smallint('stars').$type<Stars>().notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.userId, t.recipeId] }),
    check('rating_stars_check', sql`${t.stars} between 1 and 5`),
    index('rating_recipe_id_idx').on(t.recipeId),
  ],
);

/** A recipe on a member's Merkliste; at most one entry per member and recipe. Kept while the recipe is a draft. */
export const savedRecipe = pgTable(
  'saved_recipe',
  {
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    recipeId: text('recipe_id')
      .notNull()
      .references(() => recipe.id, { onDelete: 'cascade' }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.recipeId] }), index('saved_recipe_recipe_id_idx').on(t.recipeId)],
);

/** A member's private Notiz on a recipe; at most one per member and recipe. */
export const recipeNote = pgTable(
  'recipe_note',
  {
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    recipeId: text('recipe_id')
      .notNull()
      .references(() => recipe.id, { onDelete: 'cascade' }),
    text: text('text').notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.userId, t.recipeId] }),
    check('recipe_note_text_check', sql`char_length(${t.text}) between 1 and ${sql.raw(String(NOTE_MAX_LENGTH))}`),
    index('recipe_note_recipe_id_idx').on(t.recipeId),
  ],
);
