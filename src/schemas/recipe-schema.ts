import { z } from 'zod';
import type { ImageRef } from '@/libs/images';
import { UNITS, type Unit } from '@/libs/kitchen';
import { DIFFICULTIES, type Difficulty, SERVINGS_RANGE } from '@/libs/recipe';
import { aisleSchema, nameSchema, positiveDecimalText } from './catalog-schema';
import { idSchema } from './id-schema';

const minutesSchema = z.number().int().min(0).max(10_000).nullable();

/** As far as a visitor can scale a recipe. */
const baseServingsSchema = z
  .number()
  .int()
  .min(SERVINGS_RANGE.min)
  .max(SERVINGS_RANGE.max, `Die Grundportionenzahl darf höchstens ${SERVINGS_RANGE.max} sein.`);

const lineSchema = z.object({
  ingredientId: idSchema,
  /** Null for "nach Geschmack". */
  quantity: z.object({ amount: z.number().positive(), unit: z.enum(UNITS) }).nullable(),
  note: z.string().trim().max(200).nullable(),
});

/** A whole recipe as the editor saves it; `id` is missing for a new one. */
export const recipeInputSchema = z.object({
  id: idSchema.optional(),
  /** What the author typed; the server turns it (or, when empty, the title) into a free slug. */
  slug: z.string().trim().max(120),
  title: z.string().trim().min(1, 'Bitte gib einen Titel ein.').max(150, 'Der Titel darf höchstens 150 Zeichen haben.'),
  summary: z.string().trim().max(1000, 'Die Kurzbeschreibung darf höchstens 1000 Zeichen haben.'),
  coverImageId: idSchema.nullable(),
  baseServings: baseServingsSchema,
  prepMinutes: minutesSchema,
  cookMinutes: minutesSchema,
  restMinutes: minutesSchema,
  difficulty: z.enum(DIFFICULTIES),
  categoryId: idSchema,
  /** Tag names; names the catalogue does not know yet are created on save. */
  tags: z.array(z.string().trim().min(1).max(100)).max(30),
  groups: z.array(z.object({ name: z.string().trim().max(100).nullable(), lines: z.array(lineSchema) })).min(1),
  steps: z.array(z.object({ text: z.string().trim().min(1).max(5000), imageId: idSchema.nullable() })),
});
export type RecipeInput = z.infer<typeof recipeInputSchema>;

export const createIngredientInlineSchema = z.object({ name: nameSchema, aisle: aisleSchema });

/** What `/api/upload/image` answers; the browser parses it with this. */
export const uploadedImageSchema = z.object({
  imageId: idSchema,
  width: z.number().int().positive(),
  height: z.number().int().positive(),
  urls: z.array(z.object({ width: z.number().int().positive(), url: z.string() })).min(1),
});

/** The error body every refused request carries (see `errorMappingMiddleware`). */
export const errorBodySchema = z.object({ error: z.string() });

// --- the editor's form ----------------------------------------------------------

/** Client-side keys: rows need a stable id for sorting before the server has stored them. */
export type FormLine = { key: string; amount: string; unit: Unit | ''; ingredient: { id: string; name: string } | null; note: string };
export type FormGroup = { key: string; name: string; lines: FormLine[] };
export type FormStep = { key: string; text: string; image: ImageRef | null };

/** Everything the editor holds, as typed. */
export type RecipeFormValues = {
  title: string;
  slug: string;
  summary: string;
  cover: ImageRef | null;
  baseServings: string;
  prepMinutes: string;
  cookMinutes: string;
  restMinutes: string;
  difficulty: Difficulty | '';
  categoryId: string;
  tags: string[];
  groups: FormGroup[];
  steps: FormStep[];
};

const minutesText = (label: string) =>
  z
    .string()
    .trim()
    .regex(/^\d*$/, `Bitte gib die ${label} in ganzen Minuten an.`)
    .transform((text) => (text === '' ? null : Number(text)));

const formLineSchema = z
  .object({
    amount: positiveDecimalText,
    unit: z.union([z.enum(UNITS), z.literal('')]),
    ingredient: z.object({ id: idSchema, name: z.string() }).nullable(),
    note: z.string(),
  })
  .superRefine((line, ctx) => {
    if (line.ingredient === null) ctx.addIssue({ code: 'custom', message: 'Bitte wähl für jede Rezeptzutat eine Zutat aus.' });
    if (line.amount !== null && line.unit === '') ctx.addIssue({ code: 'custom', message: 'Gib zu jeder Menge eine Einheit an.' });
    if (line.amount === null && line.unit !== '') ctx.addIssue({ code: 'custom', message: 'Gib zu jeder Einheit eine Menge an.' });
  });

/** The editor's values parsed into a `RecipeInput` (without `id`), with German messages. */
export const recipeFormSchema = z
  .object({
    title: recipeInputSchema.shape.title,
    slug: recipeInputSchema.shape.slug,
    summary: recipeInputSchema.shape.summary,
    cover: z.object({ imageId: idSchema }).nullable(),
    baseServings: z
      .string()
      .trim()
      .regex(/^[1-9]\d*$/, 'Bitte gib die Grundportionenzahl als ganze Zahl ab 1 an.')
      .transform(Number)
      .pipe(baseServingsSchema),
    prepMinutes: minutesText('Arbeitszeit'),
    cookMinutes: minutesText('Koch-/Backzeit'),
    restMinutes: minutesText('Ruhezeit'),
    difficulty: z.enum(DIFFICULTIES, 'Bitte wähl eine Schwierigkeit.'),
    categoryId: z.string().min(1, 'Bitte wähl eine Kategorie.'),
    tags: recipeInputSchema.shape.tags,
    groups: z.array(z.object({ name: z.string(), lines: z.array(formLineSchema) })),
    steps: z.array(
      z.object({
        text: z.string().trim().min(1, 'Bitte füll jeden Zubereitungsschritt aus.'),
        image: z.object({ imageId: idSchema }).nullable(),
      }),
    ),
  })
  .transform(
    (form): Omit<RecipeInput, 'id'> => ({
      title: form.title,
      slug: form.slug,
      summary: form.summary,
      coverImageId: form.cover?.imageId ?? null,
      baseServings: form.baseServings,
      prepMinutes: form.prepMinutes,
      cookMinutes: form.cookMinutes,
      restMinutes: form.restMinutes,
      difficulty: form.difficulty,
      categoryId: form.categoryId,
      tags: form.tags,
      groups: form.groups.map((group) => ({
        name: group.name.trim() || null,
        lines: group.lines.map((line) => ({
          // `!`: the line refinement above rejects a line without an ingredient.
          ingredientId: line.ingredient!.id,
          quantity: line.amount !== null && line.unit !== '' ? { amount: line.amount, unit: line.unit } : null,
          note: line.note.trim() || null,
        })),
      })),
      steps: form.steps.map((step) => ({ text: step.text, imageId: step.image?.imageId ?? null })),
    }),
  );
