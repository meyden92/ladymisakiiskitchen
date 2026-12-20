import { describe, expect, test } from 'bun:test';
import {
  aggregateShoppingList,
  formatQuantity,
  type IngredientFacts,
  nutritionPerServing,
  type ShoppingEntry,
  scaleQuantity,
  toGrams,
  unitDimension,
  weightedRating,
} from './index';

function facts(overrides: Partial<IngredientFacts> = {}): IngredientFacts {
  return { id: 'ing-1', name: 'Mehl', aisle: 'dry_baking', unitWeights: {}, ...overrides };
}

describe('unitDimension', () => {
  test('classifies every unit as mass, volume or count', () => {
    expect(unitDimension('kg')).toBe('mass');
    expect(unitDimension('Tasse')).toBe('volume');
    expect(unitDimension('Bund')).toBe('count');
  });
});

describe('scaleQuantity', () => {
  test('scales linearly and keeps the unit', () => {
    expect(scaleQuantity({ amount: 200, unit: 'g' }, 4, 2)).toEqual({ amount: 100, unit: 'g' });
    expect(scaleQuantity({ amount: 200, unit: 'g' }, 4, 1)).toEqual({ amount: 50, unit: 'g' });
    expect(scaleQuantity({ amount: 2, unit: 'EL' }, 2, 20)).toEqual({ amount: 20, unit: 'EL' });
  });

  test('a quantity without amount stays without amount', () => {
    expect(scaleQuantity(null, 4, 20)).toBeNull();
  });
});

describe('toGrams', () => {
  test('converts within mass', () => {
    expect(toGrams({ amount: 1.5, unit: 'kg' }, facts())).toBe(1500);
    expect(toGrams({ amount: 200, unit: 'g' }, facts())).toBe(200);
  });

  test('converts volume to grams through the density', () => {
    expect(toGrams({ amount: 2, unit: 'EL' }, facts({ densityGPerMl: 0.5 }))).toBe(15);
    expect(toGrams({ amount: 1, unit: 'l' }, facts({ densityGPerMl: 1.03 }))).toBeCloseTo(1030);
  });

  test('1 TL is 5 ml, 1 EL 15 ml and 1 Tasse 250 ml', () => {
    const water = facts({ densityGPerMl: 1 });
    expect(toGrams({ amount: 1, unit: 'TL' }, water)).toBe(5);
    expect(toGrams({ amount: 1, unit: 'EL' }, water)).toBe(15);
    expect(toGrams({ amount: 1, unit: 'Tasse' }, water)).toBe(250);
  });

  test('volume without density is not convertible', () => {
    expect(toGrams({ amount: 2, unit: 'EL' }, facts())).toBeNull();
    expect(toGrams({ amount: 2, unit: 'EL' }, facts({ densityGPerMl: null }))).toBeNull();
  });

  test('count units convert through the unit weight, otherwise not', () => {
    expect(toGrams({ amount: 3, unit: 'Stück' }, facts({ unitWeights: { Stück: 60 } }))).toBe(180);
    expect(toGrams({ amount: 3, unit: 'Stück' }, facts())).toBeNull();
  });

  test('no quantity is not convertible', () => {
    expect(toGrams(null, facts())).toBeNull();
  });
});

describe('formatQuantity', () => {
  test('switches to kg and l from 1000', () => {
    expect(formatQuantity({ amount: 1200, unit: 'g' })).toBe('1,2 kg');
    expect(formatQuantity({ amount: 1500, unit: 'ml' })).toBe('1,5 l');
    expect(formatQuantity({ amount: 0.5, unit: 'kg' })).toBe('500 g');
    expect(formatQuantity({ amount: 1, unit: 'kg' })).toBe('1 kg');
  });

  test('rounds g and ml: to 5 from 100, whole from 10, one decimal below', () => {
    expect(formatQuantity({ amount: 104, unit: 'g' })).toBe('105 g');
    expect(formatQuantity({ amount: 14.7, unit: 'g' })).toBe('15 g');
    expect(formatQuantity({ amount: 2.34, unit: 'ml' })).toBe('2,3 ml');
  });

  test('rounds kg and l to one decimal', () => {
    expect(formatQuantity({ amount: 2.04, unit: 'kg' })).toBe('2 kg');
    expect(formatQuantity({ amount: 2.26, unit: 'l' })).toBe('2,3 l');
  });

  test('a rounding that reaches 1000 is shown in kg', () => {
    expect(formatQuantity({ amount: 999, unit: 'g' })).toBe('1 kg');
  });

  test('kg and l are rounded once, from the exact amount', () => {
    expect(formatQuantity({ amount: 1049, unit: 'g' })).toBe('1 kg');
    expect(formatQuantity({ amount: 1049, unit: 'ml' })).toBe('1 l');
  });

  test('spoons, cups and count units round to quarters shown as fractions', () => {
    expect(formatQuantity({ amount: 0.5, unit: 'TL' })).toBe('½ TL');
    expect(formatQuantity({ amount: 1.5, unit: 'EL' })).toBe('1 ½ EL');
    expect(formatQuantity({ amount: 2.3, unit: 'Tasse' })).toBe('2 ¼ Tasse');
    expect(formatQuantity({ amount: 0.8, unit: 'EL' })).toBe('¾ EL');
    expect(formatQuantity({ amount: 3, unit: 'Stück' })).toBe('3 Stück');
    expect(formatQuantity({ amount: 20, unit: 'EL' })).toBe('20 EL');
  });

  test('an amount above zero never shows as zero', () => {
    expect(formatQuantity({ amount: 0.04, unit: 'g' })).toBe('0,1 g');
    expect(formatQuantity({ amount: 0.3, unit: 'g' })).toBe('0,3 g');
    expect(formatQuantity({ amount: 0.01, unit: 'EL' })).toBe('¼ EL');
    expect(formatQuantity({ amount: 0.01, unit: 'kg' })).toBe('10 g');
  });

  test('an amount of exactly zero shows as 0', () => {
    expect(formatQuantity({ amount: 0, unit: 'g' })).toBe('0 g');
    expect(formatQuantity({ amount: 0, unit: 'EL' })).toBe('0 EL');
  });

  test('no quantity is an empty string', () => {
    expect(formatQuantity(null)).toBe('');
  });
});

function entry(lines: ShoppingEntry['lines'], overrides: Partial<ShoppingEntry> = {}): ShoppingEntry {
  return { recipeId: 'recipe-1', baseServings: 4, servings: 4, lines, ...overrides };
}

describe('aggregateShoppingList', () => {
  const noChecks = new Set<string>();

  test('2 EL and 200 g of one ingredient merge into one gram line when the density is known', () => {
    const flour = facts({ densityGPerMl: 0.5 });
    const result = aggregateShoppingList(
      [
        entry([{ quantity: { amount: 2, unit: 'EL' }, ingredient: flour }]),
        entry([{ quantity: { amount: 200, unit: 'g' }, ingredient: flour }], { recipeId: 'recipe-2' }),
      ],
      noChecks,
    );
    expect(result).toEqual([
      {
        aisle: 'dry_baking',
        label: 'Trockenwaren & Backen',
        lines: [{ ingredientId: 'ing-1', name: 'Mehl', parts: [{ amount: 215, unit: 'g' }], checked: false }],
      },
    ]);
  });

  test('without density the parts stay side by side: 200 g + 2 EL', () => {
    const flour = facts();
    const [aisle] = aggregateShoppingList(
      [
        entry([{ quantity: { amount: 2, unit: 'EL' }, ingredient: flour }]),
        entry([{ quantity: { amount: 200, unit: 'g' }, ingredient: flour }], { recipeId: 'recipe-2' }),
      ],
      noChecks,
    );
    expect(aisle?.lines[0]?.parts).toEqual([
      { amount: 200, unit: 'g' },
      { amount: 2, unit: 'EL' },
    ]);
  });

  test('volume without density from spoons is shown in the largest fitting spoon or cup unit', () => {
    const milk = facts({ id: 'milk', name: 'Milch', aisle: 'chilled' });
    const [aisle] = aggregateShoppingList(
      [
        entry([
          { quantity: { amount: 2, unit: 'Tasse' }, ingredient: milk },
          { quantity: { amount: 3, unit: 'EL' }, ingredient: milk },
        ]),
      ],
      noChecks,
    );
    expect(aisle?.lines[0]?.parts).toEqual([{ amount: 545 / 250, unit: 'Tasse' }]);
  });

  test('volume without density from ml stays in ml', () => {
    const milk = facts({ id: 'milk', name: 'Milch', aisle: 'chilled' });
    const [aisle] = aggregateShoppingList(
      [
        entry([
          { quantity: { amount: 0.2, unit: 'l' }, ingredient: milk },
          { quantity: { amount: 100, unit: 'ml' }, ingredient: milk },
        ]),
      ],
      noChecks,
    );
    expect(aisle?.lines[0]?.parts).toEqual([{ amount: 300, unit: 'ml' }]);
  });

  test('volume without density from ml and spoons is shown in ml: 200 ml + 1 TL', () => {
    const milk = facts({ id: 'milk', name: 'Milch', aisle: 'chilled' });
    const [aisle] = aggregateShoppingList(
      [
        entry([
          { quantity: { amount: 200, unit: 'ml' }, ingredient: milk },
          { quantity: { amount: 1, unit: 'TL' }, ingredient: milk },
        ]),
      ],
      noChecks,
    );
    expect(aisle?.lines[0]?.parts).toEqual([{ amount: 205, unit: 'ml' }]);
  });

  test('count units add up per unit and through the unit weight into grams', () => {
    const egg = facts({ id: 'egg', name: 'Ei', aisle: 'chilled' });
    const onion = facts({ id: 'onion', name: 'Zwiebel', aisle: 'produce', unitWeights: { Stück: 80 } });
    const result = aggregateShoppingList(
      [
        entry([
          { quantity: { amount: 2, unit: 'Stück' }, ingredient: egg },
          { quantity: { amount: 1, unit: 'Bund' }, ingredient: egg },
          { quantity: { amount: 1, unit: 'Stück' }, ingredient: onion },
        ]),
        entry(
          [
            { quantity: { amount: 3, unit: 'Stück' }, ingredient: egg },
            { quantity: { amount: 100, unit: 'g' }, ingredient: onion },
          ],
          {
            recipeId: 'recipe-2',
          },
        ),
      ],
      noChecks,
    );
    expect(result.find((a) => a.aisle === 'chilled')?.lines[0]?.parts).toEqual([
      { amount: 5, unit: 'Stück' },
      { amount: 1, unit: 'Bund' },
    ]);
    expect(result.find((a) => a.aisle === 'produce')?.lines[0]?.parts).toEqual([{ amount: 180, unit: 'g' }]);
  });

  test('salt without amount in three recipes gives exactly one null part', () => {
    const salt = facts({ id: 'salt', name: 'Salz', aisle: 'spices_oils' });
    const entries = ['a', 'b', 'c'].map((recipeId) => entry([{ quantity: null, ingredient: salt }], { recipeId }));
    const [aisle] = aggregateShoppingList(entries, noChecks);
    expect(aisle?.lines).toEqual([{ ingredientId: 'salt', name: 'Salz', parts: [null], checked: false }]);
  });

  test('checked ingredient ids are carried over', () => {
    const salt = facts({ id: 'salt', name: 'Salz', aisle: 'spices_oils' });
    const flour = facts();
    const [, aisle] = aggregateShoppingList(
      [
        entry([
          { quantity: null, ingredient: salt },
          { quantity: { amount: 1, unit: 'g' }, ingredient: flour },
        ]),
      ],
      new Set(['salt']),
    );
    expect(aisle?.lines.map((l) => [l.ingredientId, l.checked])).toEqual([['salt', true]]);
  });

  test('aisles follow the walking order and empty aisles are left out', () => {
    const lines = (['other', 'produce', 'frozen'] as const).map((aisle) => ({
      quantity: { amount: 1, unit: 'Stück' } as const,
      ingredient: facts({ id: aisle, name: aisle, aisle }),
    }));
    const result = aggregateShoppingList([entry(lines)], noChecks);
    expect(result.map((a) => a.aisle)).toEqual(['produce', 'frozen', 'other']);
  });

  test('lines inside an aisle are sorted by German name', () => {
    const lines = ['Zimt', 'Äpfel', 'Birne'].map((name) => ({
      quantity: { amount: 1, unit: 'Stück' } as const,
      ingredient: facts({ id: name, name, aisle: 'produce' }),
    }));
    const [aisle] = aggregateShoppingList([entry(lines)], noChecks);
    expect(aisle?.lines.map((l) => l.name)).toEqual(['Äpfel', 'Birne', 'Zimt']);
  });

  test('the servings of each entry are applied before adding', () => {
    const flour = facts();
    const [aisle] = aggregateShoppingList(
      [
        entry([{ quantity: { amount: 200, unit: 'g' }, ingredient: flour }], { baseServings: 4, servings: 2 }),
        entry([{ quantity: { amount: 200, unit: 'g' }, ingredient: flour }], { recipeId: 'recipe-2', baseServings: 4, servings: 8 }),
      ],
      noChecks,
    );
    expect(aisle?.lines[0]?.parts).toEqual([{ amount: 500, unit: 'g' }]);
  });

  test('an empty list gives no aisles', () => {
    expect(aggregateShoppingList([], noChecks)).toEqual([]);
  });
});

describe('nutritionPerServing', () => {
  const flour = facts({ per100g: { kcal: 350, protein: 10, fat: 1, carbs: 72 } });
  const butter = facts({ id: 'butter', name: 'Butter', per100g: { kcal: 740, protein: 0.7, fat: 82, carbs: 0.6 } });

  test('sums the lines and divides by the base servings', () => {
    const result = nutritionPerServing(
      [
        { quantity: { amount: 200, unit: 'g' }, ingredient: flour },
        { quantity: { amount: 100, unit: 'g' }, ingredient: butter },
      ],
      4,
    );
    expect(result).toEqual({ kcal: 360, protein: 5.2, fat: 21, carbs: 36.2, missing: [] });
  });

  test('an ingredient with an amount but no values is named in missing, once', () => {
    const noValues = facts({ id: 'x', name: 'Zimt' });
    const noWeight = facts({ id: 'y', name: 'Zimt', per100g: { kcal: 1, protein: 1, fat: 1, carbs: 1 } });
    const result = nutritionPerServing(
      [
        { quantity: { amount: 200, unit: 'g' }, ingredient: flour },
        { quantity: { amount: 1, unit: 'TL' }, ingredient: noValues },
        { quantity: { amount: 1, unit: 'TL' }, ingredient: noWeight },
      ],
      2,
    );
    expect(result).toEqual({ kcal: 350, protein: 10, fat: 1, carbs: 72, missing: ['Zimt'] });
  });

  test('ingredients without an amount are ignored and not reported as missing', () => {
    const salt = facts({ id: 'salt', name: 'Salz' });
    const result = nutritionPerServing(
      [
        { quantity: null, ingredient: salt },
        { quantity: { amount: 100, unit: 'g' }, ingredient: flour },
      ],
      1,
    );
    expect(result?.missing).toEqual([]);
  });

  test('without any usable value there is no result, never NaN or 0 kcal', () => {
    const salt = facts({ id: 'salt', name: 'Salz' });
    expect(nutritionPerServing([{ quantity: null, ingredient: salt }], 4)).toBeNull();
    expect(nutritionPerServing([{ quantity: { amount: 1, unit: 'TL' }, ingredient: salt }], 4)).toBeNull();
    expect(nutritionPerServing([], 4)).toBeNull();
  });
});

describe('weightedRating', () => {
  test('one 5.0 rating ranks below forty 4.8 ratings (global mean 4.0)', () => {
    expect(weightedRating(5, 1, 4)).toBeLessThan(weightedRating(4.8, 40, 4));
  });

  test('no ratings give the global mean', () => {
    expect(weightedRating(0, 0, 4.2)).toBe(4.2);
  });

  test('uses the given minimum votes as weight of the global mean', () => {
    expect(weightedRating(5, 10, 3, 10)).toBe(4);
  });
});
