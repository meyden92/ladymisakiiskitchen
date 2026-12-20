import { sql } from 'drizzle-orm';
import { boolean, check, index, integer, pgTable, primaryKey, text, timestamp } from 'drizzle-orm/pg-core';
import { SHOPPING_ITEM_MAX_LENGTH } from '../../schemas/shopping-list-schema';
import { user } from './auth';
import { recipe } from './recipes';

/** A member's one Einkaufsliste: chosen recipes, ticked computed lines and own entries. */

/** A recipe on the Einkaufsliste with its chosen Portionen; kept while the recipe is a draft, counted only while published. */
export const shoppingListRecipe = pgTable(
  'shopping_list_recipe',
  {
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    recipeId: text('recipe_id')
      .notNull()
      .references(() => recipe.id, { onDelete: 'cascade' }),
    servings: integer('servings').notNull(),
    addedAt: timestamp('added_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.userId, t.recipeId] }),
    check('shopping_list_recipe_servings_check', sql`${t.servings} > 0`),
    index('shopping_list_recipe_recipe_id_idx').on(t.recipeId),
  ],
);

/** An own entry („Spülmittel“), shown under „Sonstiges“. */
export const shoppingListItem = pgTable(
  'shopping_list_item',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    text: text('text').notNull(),
    checked: boolean('checked').notNull().default(false),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    check('shopping_list_item_text_check', sql`char_length(${t.text}) between 1 and ${sql.raw(String(SHOPPING_ITEM_MAX_LENGTH))}`),
    index('shopping_list_item_user_id_idx').on(t.userId),
  ],
);

/**
 * A ticked computed line. `line_key` is the ingredient id, deliberately
 * without a foreign key: merging ingredients re-keys it (`mergeIngredientRecords`).
 */
export const shoppingListCheck = pgTable(
  'shopping_list_check',
  {
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    lineKey: text('line_key').notNull(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.lineKey] })],
);
