import { z } from 'zod';
import { AISLES, COUNT_UNITS, type CountUnit } from '@/libs/kitchen';

const idSchema = z.string().min(1);

export const nameSchema = z.string().trim().min(1, 'Bitte gib einen Namen ein.').max(100, 'Der Name darf höchstens 100 Zeichen haben.');

export const aisleSchema = z.enum(AISLES, 'Bitte wähl eine Abteilung.');

const per100gSchema = z.object({
  kcal: z.number().nonnegative(),
  protein: z.number().nonnegative(),
  fat: z.number().nonnegative(),
  carbs: z.number().nonnegative(),
});

/** An ingredient as the author saves it: what the catalogue stores apart from id and source. */
export const ingredientInputSchema = z.object({
  name: nameSchema,
  aisle: aisleSchema,
  densityGPerMl: z.number().positive().nullable(),
  unitWeights: z.partialRecord(z.enum(COUNT_UNITS), z.number().positive()),
  per100g: per100gSchema.nullable(),
});
export type IngredientInput = z.infer<typeof ingredientInputSchema>;

export const updateIngredientSchema = ingredientInputSchema.extend({ id: idSchema });

export const mergeIngredientsSchema = z
  .object({ keepId: idSchema, removeId: idSchema })
  .refine(({ keepId, removeId }) => keepId !== removeId, 'Eine Zutat lässt sich nicht mit sich selbst zusammenführen.');

export const idOnlySchema = z.object({ id: idSchema });

export const listIngredientsSchema = z.object({ q: z.string().trim().max(100).default(''), page: z.number().int().min(1).default(1) });

export const suggestIngredientsSchema = z.object({ q: z.string().trim().max(100) });

/** Creates when `id` is missing, renames otherwise. Categories and tags share it. */
export const saveNamedSchema = z.object({ id: idSchema.optional(), name: nameSchema });

export const nameOnlySchema = saveNamedSchema.pick({ name: true });

export const reorderCategoriesSchema = z.object({ ids: z.array(idSchema).min(1) });

/** A stored number as the author types it: German decimal comma, no grouping; empty when unknown. The reverse of `decimalText`. */
export function formatDecimalInput(value: number | null | undefined): string {
  return value == null ? '' : value.toLocaleString('de-DE', { useGrouping: false, maximumFractionDigits: 3 });
}

/** A German decimal as typed ("1,5" or "1.5"), empty for "unknown". */
const decimalText = z
  .string()
  .trim()
  .regex(/^(\d+([.,]\d+)?)?$/, 'Bitte gib eine Zahl ein, etwa 1,5.')
  .transform((text) => (text === '' ? null : Number(text.replace(',', '.'))));

export const positiveDecimalText = decimalText.refine((value) => value !== 0, 'Der Wert muss größer als 0 sein.');

/**
 * The ingredient dialog's fields, all text as typed, parsed into an
 * `IngredientInput`. Nutrition is all four values or none: the Küchenrechner
 * treats a partial set as unknown.
 */
export const ingredientFormSchema = z
  .object({
    name: nameSchema,
    aisle: aisleSchema,
    densityGPerMl: positiveDecimalText,
    unitWeights: z.object(
      Object.fromEntries(COUNT_UNITS.map((unit) => [unit, positiveDecimalText])) as Record<CountUnit, typeof positiveDecimalText>, // as: fromEntries loses the key union; COUNT_UNITS is the single source
    ),
    kcal: decimalText,
    protein: decimalText,
    fat: decimalText,
    carbs: decimalText,
  })
  .superRefine((form, ctx) => {
    const nutrition = [form.kcal, form.protein, form.fat, form.carbs];
    if (nutrition.some((value) => value === null) && nutrition.some((value) => value !== null)) {
      ctx.addIssue({ code: 'custom', path: ['kcal'], message: 'Gib alle vier Nährwerte an oder keinen.' });
    }
  })
  .transform(({ kcal, protein, fat, carbs, unitWeights, ...rest }): IngredientInput => {
    const weights: IngredientInput['unitWeights'] = {};
    for (const unit of COUNT_UNITS) {
      const grams = unitWeights[unit];
      if (grams !== null) weights[unit] = grams;
    }
    return {
      ...rest,
      unitWeights: weights,
      per100g: kcal !== null && protein !== null && fat !== null && carbs !== null ? { kcal, protein, fat, carbs } : null,
    };
  });
export type IngredientFormValues = z.input<typeof ingredientFormSchema>;
