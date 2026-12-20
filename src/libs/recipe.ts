/** Recipe vocabulary shared by the schema, the server and the pages. Imported by the browser, so nothing server-only. */

import { formatQuantity, type Quantity } from './kitchen';

/** A recipe's slug when its title leaves nothing usable (an emoji-only title). */
export const FALLBACK_RECIPE_SLUG = 'rezept';

export const RECIPE_STATUSES = ['draft', 'published'] as const;
export type RecipeStatus = (typeof RECIPE_STATUSES)[number];

const DIFFICULTY_LABELS = { easy: 'einfach', medium: 'mittel', hard: 'anspruchsvoll' } as const;

export type Difficulty = keyof typeof DIFFICULTY_LABELS;
export const DIFFICULTIES = Object.keys(DIFFICULTY_LABELS) as Difficulty[]; // as: Object.keys loses the key union; DIFFICULTY_LABELS is the single source

export function difficultyLabel<D extends Difficulty>(difficulty: D): (typeof DIFFICULTY_LABELS)[D] {
  return DIFFICULTY_LABELS[difficulty];
}

/** Working, cooking and resting time together; a time left empty counts as none. */
export function totalMinutes(times: { prepMinutes: number | null; cookMinutes: number | null; restMinutes: number | null }): number {
  return (times.prepMinutes ?? 0) + (times.cookMinutes ?? 0) + (times.restMinutes ?? 0);
}

/** "50 Min." or "1 Std. 20 Min." */
export function formatMinutes(minutes: number): string {
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  if (hours === 0) return `${rest} Min.`;
  return rest === 0 ? `${hours} Std.` : `${hours} Std. ${rest} Min.`;
}

/** The servings a visitor can scale a recipe to. */
export const SERVINGS_RANGE = { min: 1, max: 50 } as const;

/** "1 Portion", "4 Portionen". */
export function servingsLabel(servings: number): string {
  return `${servings.toLocaleString('de-DE')} ${servings === 1 ? 'Portion' : 'Portionen'}`;
}

/** What a recipe ingredient without a quantity says instead. */
export const TO_TASTE = 'nach Geschmack';

/** A recipe ingredient's amount ("200 g", null without a quantity) and name with its Zusatz ("Weizenmehl, gesiebt"). */
export function ingredientLineParts(line: { quantity: Quantity; note: string | null; ingredient: { name: string } }): {
  amount: string | null;
  name: string;
} {
  return {
    amount: line.quantity && formatQuantity(line.quantity),
    name: line.note ? `${line.ingredient.name}, ${line.note}` : line.ingredient.name,
  };
}

/** "200 g Weizenmehl, gesiebt" or "Salz nach Geschmack". */
export function ingredientLineText(line: { quantity: Quantity; note: string | null; ingredient: { name: string } }): string {
  const { amount, name } = ingredientLineParts(line);
  return amount ? `${amount} ${name}` : `${name} ${TO_TASTE}`;
}
