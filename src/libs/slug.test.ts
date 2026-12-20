import { describe, expect, test } from 'bun:test';
import { slugify, uniqueSlug } from './slug';

describe('slugify', () => {
  test('lower-cases, spells out umlauts and joins words with hyphens', () => {
    expect(slugify('Süße Grüße aus Köln')).toBe('suesse-gruesse-aus-koeln');
  });

  test('drops other accents and punctuation and trims the hyphens', () => {
    expect(slugify('  Crème brûlée & Café!  ')).toBe('creme-brulee-cafe');
  });

  test('returns an empty string when nothing usable is left', () => {
    expect(slugify('🍰 !!')).toBe('');
  });
});

describe('uniqueSlug', () => {
  const taken = (...slugs: string[]) => {
    const set = new Set(slugs);
    return async (slug: string) => set.has(slug);
  };

  test('keeps a free slug as it is', async () => {
    expect(await uniqueSlug('dessert', 'kategorie', taken())).toBe('dessert');
  });

  test('appends -2, -3 … until the slug is free', async () => {
    expect(await uniqueSlug('dessert', 'kategorie', taken('dessert', 'dessert-2'))).toBe('dessert-3');
  });

  test('uses the fallback for an empty base, with the same suffix rule', async () => {
    expect(await uniqueSlug('', 'tag', taken('tag'))).toBe('tag-2');
  });
});
