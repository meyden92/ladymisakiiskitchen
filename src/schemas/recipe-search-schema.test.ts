import { describe, expect, test } from 'bun:test';
import {
  conflictingIngredientIds,
  droppedSearchParams,
  type RecipeSearch,
  recipeSearchSchema,
  validateRecipeSearch,
} from './recipe-search-schema';

describe('recipeSearchSchema', () => {
  test('keeps a valid search as the URL carries it', () => {
    const raw: RecipeSearch = {
      q: 'Käse',
      kategorie: 'hauptgericht',
      tags: ['vegetarisch', 'deftig'],
      maxMinuten: 30,
      schwierigkeit: 'einfach',
      minSterne: 4,
      mit: ['a1'],
      ohne: ['b2'],
      sortierung: 'beliebt',
      seite: 2,
    };
    expect(recipeSearchSchema.parse(raw)).toEqual(raw);
  });

  test('takes a single tag, as the recipe page links it, as a list', () => {
    expect(recipeSearchSchema.parse({ tags: 'vegetarisch' })).toEqual({ tags: ['vegetarisch'] });
  });

  test('reads a search term the router parsed as a number as text', () => {
    expect(recipeSearchSchema.parse({ q: 1000 })).toEqual({ q: '1000' });
  });

  test('drops manipulated values instead of failing', () => {
    expect(
      recipeSearchSchema.parse({
        seite: -1,
        minSterne: 9,
        maxMinuten: 17,
        schwierigkeit: 'medium',
        sortierung: 'zufall',
        kategorie: '<script>',
        mit: Array.from({ length: 11 }, (_, i) => `z${i}`),
      }),
    ).toEqual({});
  });

  test('drops an empty search term', () => {
    expect(recipeSearchSchema.parse({ q: '   ' })).toEqual({});
  });
});

describe('droppedSearchParams', () => {
  test('names the parameters the URL carried but the schema dropped', () => {
    const raw = { seite: -1, minSterne: 9, q: 'Suppe', fremd: 'x' };
    expect(droppedSearchParams(raw, recipeSearchSchema.parse(raw))).toEqual(['minSterne', 'seite']);
  });
});

describe('conflictingIngredientIds', () => {
  test('finds an ingredient that is both required and excluded', () => {
    expect(conflictingIngredientIds({ mit: ['a', 'b'], ohne: ['b', 'c'] })).toEqual(['b']);
    expect(conflictingIngredientIds({ mit: ['a'], ohne: ['c'] })).toEqual([]);
    expect(conflictingIngredientIds({})).toEqual([]);
  });
});

describe('validateRecipeSearch', () => {
  test('keeps the names of dropped parameters in the search, so the page can say what it ignored', () => {
    expect(validateRecipeSearch({ q: 'Suppe', seite: -1, minSterne: 9 })).toEqual({ q: 'Suppe', ignoriert: ['minSterne', 'seite'] });
  });

  test('never names a parameter the URL holds validly, whatever `ignoriert` claims', () => {
    expect(validateRecipeSearch({ q: 'Suppe', ignoriert: ['q', 'seite'] })).toEqual({ q: 'Suppe', ignoriert: ['seite'] });
    expect(validateRecipeSearch({ q: 'Suppe', ignoriert: ['q'] })).toEqual({ q: 'Suppe' });
  });

  test('leaves a valid search as it is', () => {
    expect(validateRecipeSearch({ q: 'Suppe', ignoriert: ['seite'] })).toEqual({ q: 'Suppe', ignoriert: ['seite'] });
    expect(validateRecipeSearch({ seite: 2 })).toEqual({ seite: 2 });
  });
});
