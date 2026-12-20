import { integer, pgTable, text, timestamp } from 'drizzle-orm/pg-core';

/** An uploaded photo: a recipe's, a step's, an account's Profilbild or a Kategoriebild. Its objects live under `images/<id>/` in the media bucket. */
export const image = pgTable('image', {
  id: text('id').primaryKey(),
  originalKey: text('original_key').notNull(),
  width: integer('width').notNull(),
  height: integer('height').notNull(),
  /** The widths of the `w<width>.webp` variants, ascending. */
  variantWidths: integer('variant_widths').array().notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
});
