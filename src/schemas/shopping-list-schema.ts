import { z } from 'zod';
import { SERVINGS_RANGE } from '@/libs/recipe';

/** An own entry on the Einkaufsliste holds 1–200 characters (the table's CHECK counts the same bound). */
export const SHOPPING_ITEM_MAX_LENGTH = 200;

export const shoppingItemTextSchema = z
  .string()
  .trim()
  .min(1, 'Gib einen Eintrag ein.')
  .max(SHOPPING_ITEM_MAX_LENGTH, `Ein Eintrag darf höchstens ${SHOPPING_ITEM_MAX_LENGTH} Zeichen haben.`);

export const shoppingServingsSchema = z
  .number()
  .int()
  .min(SERVINGS_RANGE.min, `Wähl mindestens ${SERVINGS_RANGE.min} Portion.`)
  .max(SERVINGS_RANGE.max, `Wähl höchstens ${SERVINGS_RANGE.max} Portionen.`);
