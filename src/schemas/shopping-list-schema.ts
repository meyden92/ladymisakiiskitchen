import { z } from 'zod';
import { SHOPPING_ITEM_MAX_LENGTH } from '@/libs/limits';
import { SERVINGS_RANGE } from '@/libs/recipe';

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
