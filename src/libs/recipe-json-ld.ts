import type { RecipeView } from '@/db/queries/recipes';
import { largestImageUrl } from '@/libs/images';
import { formatQuantity, nutritionPerServing } from '@/libs/kitchen';
import { servingsLabel } from '@/libs/recipe';

/** schema.org `Recipe` for a recipe page's head. Imported by the browser, so nothing server-only. */

type JsonValue = string | number | boolean | null | JsonValue[] | { [key: string]: JsonValue | undefined };
/** JSON only, so it crosses the server function intact; an `undefined` field is left out. */
export type JsonLdObject = { [key: string]: JsonValue | undefined };

type JsonLdExtras = (view: RecipeView) => Promise<JsonLdObject>;

const extrasSources: JsonLdExtras[] = [];

/**
 * Adds fields to every recipe's JSON-LD, such as `aggregateRating`. The sources
 * run on the server only, in `getRecipeBySlug`, so they may read the database.
 */
export function registerRecipeJsonLdExtras(fn: JsonLdExtras): void {
  extrasSources.push(fn);
}

/** The fields every registered source adds for `view`, later sources winning. */
export async function recipeJsonLdExtras(view: RecipeView): Promise<JsonLdObject> {
  const parts = await Promise.all(extrasSources.map((source) => source(view)));
  return Object.assign({}, ...parts);
}

/** ISO 8601 duration: `PT50M`, `PT1H20M`, `PT2H`. */
function isoDuration(minutes: number): string {
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return `PT${hours > 0 ? `${hours}H` : ''}${rest > 0 || hours === 0 ? `${rest}M` : ''}`;
}

/** A time left empty is left out; `JSON.stringify` drops `undefined`. */
function optionalDuration(minutes: number | null): string | undefined {
  return minutes === null ? undefined : isoDuration(minutes);
}

/** "200 g Weizenmehl, gesiebt" or "Salz nach Geschmack", in the base servings. */
function ingredientLineText(line: RecipeView['groups'][number]['lines'][number]): string {
  const name = line.note ? `${line.ingredient.name}, ${line.note}` : line.ingredient.name;
  return line.quantity ? `${formatQuantity(line.quantity)} ${name}` : `${name} nach Geschmack`;
}

export function recipeJsonLd(view: RecipeView, extras: JsonLdObject = {}): JsonLdObject {
  const nutrition = nutritionPerServing(
    view.groups.flatMap((group) => group.lines),
    view.baseServings,
  );
  const noTimes = view.prepMinutes === null && view.cookMinutes === null && view.restMinutes === null;
  return {
    '@context': 'https://schema.org',
    '@type': 'Recipe',
    name: view.title,
    image: view.cover ? [largestImageUrl(view.cover)] : undefined,
    description: view.summary,
    prepTime: optionalDuration(view.prepMinutes),
    cookTime: optionalDuration(view.cookMinutes),
    totalTime: noTimes ? undefined : isoDuration(view.totalMinutes),
    recipeYield: servingsLabel(view.baseServings),
    recipeCategory: view.category.name,
    keywords: view.tags.length > 0 ? view.tags.map((tag) => tag.name).join(', ') : undefined,
    recipeIngredient: view.groups.flatMap((group) => group.lines.map(ingredientLineText)),
    recipeInstructions: view.steps.map((step) => ({ '@type': 'HowToStep', text: step.text })),
    nutrition: nutrition
      ? {
          '@type': 'NutritionInformation',
          calories: `${nutrition.kcal} kcal`,
          proteinContent: `${nutrition.protein} g`,
          fatContent: `${nutrition.fat} g`,
          carbohydrateContent: `${nutrition.carbs} g`,
        }
      : undefined,
    datePublished: view.publishedAt?.toISOString(),
    author: { '@type': 'Person', name: 'Jul' },
    ...extras,
  };
}
