import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { z } from 'zod';
import { AISLES, COUNT_UNITS } from '@/libs/kitchen';

/**
 * The only unit weights that do not come from a USDA portion: "Prise" is 0.5 g
 * for salt and spices, "Packung" and "Dose" are the usual German pack sizes.
 */
const PRISE_GRAMS = 0.5;
const PACK_GRAMS: Record<string, { Packung?: number; Dose?: number }> = {
  Backpulver: { Packung: 15 },
  Vanillezucker: { Packung: 8 },
  Trockenhefe: { Packung: 7 },
  Frischhefe: { Packung: 42 },
  Butter: { Packung: 250 },
  'Gehackte Tomaten': { Dose: 400 },
  'Passierte Tomaten': { Dose: 400 },
  'Kichererbsen (Dose)': { Dose: 400 },
  'Kidneybohnen (Dose)': { Dose: 400 },
  'Weiße Bohnen (Dose)': { Dose: 400 },
  'Mais (Dose)': { Dose: 400 },
  Kokosmilch: { Dose: 400 },
};

const entrySchema = z.strictObject({
  name: z.string().trim().min(1),
  aisle: z.enum(AISLES),
  fdcId: z.number().int().positive().optional(),
  densityGPerMl: z.number().min(0.1).max(2.5).optional(),
  unitWeights: z.partialRecord(z.enum(COUNT_UNITS), z.number().positive()).optional(),
  per100g: z
    .strictObject({
      kcal: z.number().min(0).max(950),
      protein: z.number().min(0).max(100),
      fat: z.number().min(0).max(100),
      carbs: z.number().min(0).max(100),
    })
    .optional(),
});

const entries = z.array(entrySchema).parse(JSON.parse(readFileSync(resolve(import.meta.dirname, 'ingredients.json'), 'utf8')));
const byName = (name: string) => {
  const entry = entries.find((candidate) => candidate.name === name);
  if (!entry) throw new Error(`${name} fehlt im Startkatalog`);
  return entry;
};

describe('Startkatalog ingredients.json', () => {
  test('has at least 280 entries with unique names, ignoring case', () => {
    expect(entries.length).toBeGreaterThanOrEqual(280);
    const names = entries.map((entry) => entry.name.toLowerCase());
    expect(new Set(names).size).toBe(names.length);
  });

  test('covers every aisle but "other" with at least 5 entries', () => {
    for (const aisle of AISLES.filter((candidate) => candidate !== 'other')) {
      expect(entries.filter((entry) => entry.aisle === aisle).length).toBeGreaterThanOrEqual(5);
    }
  });

  test('at least 90 % have nutrition per 100 g', () => {
    const withNutrition = entries.filter((entry) => entry.per100g).length;
    expect(withNutrition / entries.length).toBeGreaterThanOrEqual(0.9);
  });

  test('every value comes from a USDA row: no fdcId, no values', () => {
    for (const entry of entries.filter((candidate) => !candidate.fdcId)) {
      expect(entry.per100g).toBeUndefined();
      expect(entry.densityGPerMl).toBeUndefined();
      expect(Object.keys(entry.unitWeights ?? {}).filter((unit) => unit !== 'Packung' && unit !== 'Dose')).toEqual([]);
    }
  });

  test('unit weights not read from USDA are exactly the documented standards', () => {
    for (const entry of entries) {
      const weights = entry.unitWeights ?? {};
      if (weights.Prise !== undefined) expect(weights.Prise).toBe(PRISE_GRAMS);
      expect(weights.Packung).toBe(PACK_GRAMS[entry.name]?.Packung);
      expect(weights.Dose).toBe(PACK_GRAMS[entry.name]?.Dose);
    }
    for (const name of Object.keys(PACK_GRAMS)) byName(name);
  });

  test('known staples carry the expected values', () => {
    const flourDensity = byName('Weizenmehl').densityGPerMl;
    expect(flourDensity).toBeGreaterThanOrEqual(0.5);
    expect(flourDensity).toBeLessThanOrEqual(0.6);
    const egg = byName('Ei').unitWeights?.Stück;
    expect(egg).toBeGreaterThanOrEqual(50);
    expect(egg).toBeLessThanOrEqual(60);
    // A German "Stück Brokkoli" is a head: USDA's "bunch" (608 g) comes closest, its 151 g "stalk" is far too little.
    expect(byName('Brokkoli').unitWeights?.Stück).toBeGreaterThanOrEqual(400);
    expect(byName('Eiweiß').densityGPerMl).toBeCloseTo(1.03, 2);
    expect(byName('Eigelb').densityGPerMl).toBeCloseTo(1.03, 2);
    const butterKcal = byName('Butter').per100g?.kcal;
    expect(butterKcal).toBeGreaterThanOrEqual(700);
    expect(butterKcal).toBeLessThanOrEqual(750);
  });
});
