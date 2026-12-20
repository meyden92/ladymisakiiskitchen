/** Küchenrechner: pure quantity, shopping-list, nutrition and rating rules. No DB, I/O or React in here. */

export const UNITS = ['g', 'kg', 'ml', 'l', 'TL', 'EL', 'Tasse', 'Stück', 'Prise', 'Bund', 'Packung', 'Dose'] as const;
export type Unit = (typeof UNITS)[number];

type Dimension = 'mass' | 'volume' | 'count';

/** `factor` converts one unit to the base of its dimension: g for mass, ml for volume. Count units have no factor. */
const UNIT_INFO = {
  g: { dimension: 'mass', factor: 1 },
  kg: { dimension: 'mass', factor: 1000 },
  ml: { dimension: 'volume', factor: 1 },
  l: { dimension: 'volume', factor: 1000 },
  TL: { dimension: 'volume', factor: 5 },
  EL: { dimension: 'volume', factor: 15 },
  Tasse: { dimension: 'volume', factor: 250 },
  Stück: { dimension: 'count', factor: 1 },
  Prise: { dimension: 'count', factor: 1 },
  Bund: { dimension: 'count', factor: 1 },
  Packung: { dimension: 'count', factor: 1 },
  Dose: { dimension: 'count', factor: 1 },
} as const satisfies Record<Unit, { dimension: Dimension; factor: number }>;

export function unitDimension(unit: Unit): Dimension {
  return UNIT_INFO[unit].dimension;
}

/** The units an ingredient converts to grams only through its own weight per piece (`ingredient_unit_weight`). */
export type CountUnit = { [U in Unit]: (typeof UNIT_INFO)[U]['dimension'] extends 'count' ? U : never }[Unit];
export const COUNT_UNITS = UNITS.filter((unit): unit is CountUnit => unitDimension(unit) === 'count');

/** In walking order through the shop. */
export const AISLES = [
  'produce',
  'bakery',
  'chilled',
  'meat_fish',
  'frozen',
  'dry_baking',
  'spices_oils',
  'canned',
  'drinks',
  'other',
] as const;
export type Aisle = (typeof AISLES)[number];

const AISLE_LABELS = {
  produce: 'Obst & Gemüse',
  bakery: 'Brot & Backwaren',
  chilled: 'Kühlregal',
  meat_fish: 'Fleisch & Fisch',
  frozen: 'Tiefkühl',
  dry_baking: 'Trockenwaren & Backen',
  spices_oils: 'Gewürze & Öle',
  canned: 'Konserven',
  drinks: 'Getränke',
  other: 'Sonstiges',
} as const satisfies Record<Aisle, string>;

export function aisleLabel(aisle: Aisle): string {
  return AISLE_LABELS[aisle];
}

/** `null` means "nach Geschmack". */
export type Quantity = { amount: number; unit: Unit } | null;

/** A Zutat as pickers, chips and the search name it. */
export type NamedIngredient = { id: string; name: string };

/** The Nährwerte a Zutat stores per 100 g: Energie in kcal, the rest in g. */
export const NUTRIENTS = ['kcal', 'protein', 'fat', 'carbs'] as const;
export type Nutrient = (typeof NUTRIENTS)[number];
export type NutritionValues = Record<Nutrient, number>;

/** All four values or none: the Küchenrechner treats a partial set as unknown. */
export function completeNutrition(values: Record<Nutrient, number | null>): NutritionValues | null {
  const { kcal, protein, fat, carbs } = values;
  return kcal !== null && protein !== null && fat !== null && carbs !== null ? { kcal, protein, fat, carbs } : null;
}

export type IngredientFacts = {
  id: string;
  name: string;
  aisle: Aisle;
  densityGPerMl?: number | null;
  unitWeights: Partial<Record<Unit, number>>;
  per100g?: NutritionValues | null;
};

export function scaleQuantity(q: Quantity, fromServings: number, toServings: number): Quantity {
  if (q === null) return null;
  return { amount: (q.amount * toServings) / fromServings, unit: q.unit };
}

/** `null` when the quantity has no amount or cannot be converted (volume without density, count without unit weight). */
export function toGrams(q: Quantity, facts: IngredientFacts): number | null {
  if (q === null) return null;
  const { dimension, factor } = UNIT_INFO[q.unit];
  switch (dimension) {
    case 'mass':
      return q.amount * factor;
    case 'volume':
      return facts.densityGPerMl ? q.amount * factor * facts.densityGPerMl : null;
    case 'count': {
      const unitWeight = facts.unitWeights[q.unit];
      return unitWeight === undefined ? null : q.amount * unitWeight;
    }
    default: {
      const unreachable: never = dimension;
      return unreachable;
    }
  }
}

const numberFormat = new Intl.NumberFormat('de-DE', { maximumFractionDigits: 1, useGrouping: false });

/** Rounds a g or ml amount: to 5 from 100, whole from 10, one decimal below. Never rounds a positive amount to 0. */
function roundSmallAmount(amount: number): number {
  if (amount === 0) return 0;
  if (amount >= 100) return Math.round(amount / 5) * 5;
  if (amount >= 10) return Math.round(amount);
  return Math.max(Math.round(amount * 10) / 10, 0.1);
}

const FRACTIONS = ['', '¼', '½', '¾'] as const;

/** Quarter steps shown as ¼, ½, ¾. Never rounds a positive amount to 0. */
function formatQuarters(amount: number): string {
  if (amount === 0) return '0';
  const quarters = Math.max(Math.round(amount * 4), 1);
  const whole = Math.floor(quarters / 4);
  const fraction = FRACTIONS[quarters % 4];
  return [whole > 0 ? String(whole) : '', fraction].filter(Boolean).join(' ');
}

export function formatQuantity(q: Quantity): string {
  if (q === null) return '';
  switch (q.unit) {
    case 'g':
    case 'kg':
    case 'ml':
    case 'l': {
      const [baseUnit, bigUnit] = unitDimension(q.unit) === 'mass' ? (['g', 'kg'] as const) : (['ml', 'l'] as const);
      const base = q.amount * UNIT_INFO[q.unit].factor;
      const rounded = roundSmallAmount(base);
      if (rounded < 1000) return `${numberFormat.format(rounded)} ${baseUnit}`;
      return `${numberFormat.format(Math.round(base / 100) / 10)} ${bigUnit}`;
    }
    case 'TL':
    case 'EL':
    case 'Tasse':
    case 'Stück':
    case 'Prise':
    case 'Bund':
    case 'Packung':
    case 'Dose':
      return `${formatQuarters(q.amount)} ${q.unit}`;
    default: {
      const unreachable: never = q.unit;
      return unreachable;
    }
  }
}

export type ShoppingEntry = {
  recipeId: string;
  baseServings: number;
  servings: number;
  lines: { quantity: Quantity; ingredient: IngredientFacts }[];
};

export type ShoppingLine = { ingredientId: string; name: string; parts: Quantity[]; checked: boolean };

/** Spoon and cup units from largest to smallest, for showing density-less volume that came from them. */
const SPOON_UNITS = ['Tasse', 'EL', 'TL'] as const;

function isSpoonUnit(unit: Unit): unit is (typeof SPOON_UNITS)[number] {
  return SPOON_UNITS.some((spoon) => spoon === unit);
}

type IngredientTotals = {
  facts: IngredientFacts;
  grams: number | null;
  ml: number | null;
  /** True while every volume part came from TL, EL or Tasse; any ml or l part shows the sum in ml. */
  volumeOnlySpoons: boolean;
  counts: Map<Unit, number>;
  hasNoAmount: boolean;
};

function addTo(total: number | null, amount: number): number {
  return (total ?? 0) + amount;
}

function addQuantity(totals: IngredientTotals, quantity: Quantity): void {
  if (quantity === null) {
    totals.hasNoAmount = true;
    return;
  }
  const grams = toGrams(quantity, totals.facts);
  if (grams !== null) {
    totals.grams = addTo(totals.grams, grams);
    return;
  }
  const dimension = unitDimension(quantity.unit);
  switch (dimension) {
    case 'volume':
      totals.ml = addTo(totals.ml, quantity.amount * UNIT_INFO[quantity.unit].factor);
      totals.volumeOnlySpoons &&= isSpoonUnit(quantity.unit);
      return;
    case 'count':
      totals.counts.set(quantity.unit, (totals.counts.get(quantity.unit) ?? 0) + quantity.amount);
      return;
    case 'mass':
      // Mass always converts to grams above.
      return;
    default: {
      const unreachable: never = dimension;
      throw new Error(`Unhandled dimension: ${String(unreachable)}`);
    }
  }
}

function volumePart(ml: number, onlySpoons: boolean): Quantity {
  if (!onlySpoons) return { amount: ml, unit: 'ml' };
  const unit = SPOON_UNITS.find((u) => ml >= UNIT_INFO[u].factor) ?? 'TL';
  return { amount: ml / UNIT_INFO[unit].factor, unit };
}

function partsOf(totals: IngredientTotals): Quantity[] {
  const parts: Quantity[] = [];
  if (totals.grams !== null) parts.push({ amount: totals.grams, unit: 'g' });
  if (totals.ml !== null) parts.push(volumePart(totals.ml, totals.volumeOnlySpoons));
  for (const unit of UNITS) {
    const amount = totals.counts.get(unit);
    if (amount !== undefined) parts.push({ amount, unit });
  }
  if (totals.hasNoAmount) parts.push(null);
  return parts;
}

export function aggregateShoppingList(
  entries: ShoppingEntry[],
  checkedIngredientIds: Set<string>,
): { aisle: Aisle; label: string; lines: ShoppingLine[] }[] {
  const byIngredient = new Map<string, IngredientTotals>();
  for (const entry of entries) {
    for (const { quantity, ingredient } of entry.lines) {
      let totals = byIngredient.get(ingredient.id);
      if (!totals) {
        totals = { facts: ingredient, grams: null, ml: null, volumeOnlySpoons: true, counts: new Map(), hasNoAmount: false };
        byIngredient.set(ingredient.id, totals);
      }
      addQuantity(totals, scaleQuantity(quantity, entry.baseServings, entry.servings));
    }
  }

  return AISLES.flatMap((aisle) => {
    const lines = [...byIngredient.values()]
      .filter((totals) => totals.facts.aisle === aisle)
      .map((totals) => ({
        ingredientId: totals.facts.id,
        name: totals.facts.name,
        parts: partsOf(totals),
        checked: checkedIngredientIds.has(totals.facts.id),
      }))
      .sort((a, b) => a.name.localeCompare(b.name, 'de'));
    return lines.length > 0 ? [{ aisle, label: aisleLabel(aisle), lines }] : [];
  });
}

export type Nutrition = NutritionValues & { missing: string[] };

const roundToTenth = (value: number) => Math.round(value * 10) / 10;

/** `null` when no line has usable values. Amounts are those of `baseServings` servings. */
export function nutritionPerServing(lines: { quantity: Quantity; ingredient: IngredientFacts }[], baseServings: number): Nutrition | null {
  const total: NutritionValues = { kcal: 0, protein: 0, fat: 0, carbs: 0 };
  const missing = new Set<string>();
  let usableLines = 0;
  for (const { quantity, ingredient } of lines) {
    if (quantity === null) continue;
    const grams = toGrams(quantity, ingredient);
    if (!ingredient.per100g || grams === null) {
      missing.add(ingredient.name);
      continue;
    }
    usableLines++;
    for (const key of NUTRIENTS) {
      total[key] += (ingredient.per100g[key] * grams) / 100;
    }
  }
  if (usableLines === 0) return null;
  return {
    kcal: Math.round(total.kcal / baseServings),
    protein: roundToTenth(total.protein / baseServings),
    fat: roundToTenth(total.fat / baseServings),
    carbs: roundToTenth(total.carbs / baseServings),
    missing: [...missing],
  };
}

/** Bayes mean: few ratings are pulled toward `globalMean`, so one 5.0 does not beat many very good ratings. */
export function weightedRating(avg: number, count: number, globalMean: number, minVotes = 5): number {
  return (minVotes * globalMean + avg * count) / (minVotes + count);
}
