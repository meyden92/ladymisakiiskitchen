import { describe, expect, test } from 'bun:test';
import { safeRedirectPath } from './paths';

describe('safeRedirectPath', () => {
  test.each([
    ['/konto', '/konto'],
    ['/rezepte?seite=2#oben', '/rezepte?seite=2#oben'],
  ])('keeps the path %p on this site', (input, expected) => {
    expect(safeRedirectPath(input)).toBe(expected);
  });

  test.each([
    ['//evil.example'],
    ['/\\evil.example'],
    ['/\t/evil.example'],
    ['https://evil.example/'],
    ['javascript:alert(1)'],
    ['/.//evil.example'],
    ['/a/..//evil.example'],
    ['/./\\evil.example'],
    ['/%2e//evil.example'],
  ])('turns %p into the start page', (input) => {
    expect(safeRedirectPath(input)).toBe('/');
  });

  test('turns a missing value into the start page', () => {
    expect(safeRedirectPath(undefined)).toBe('/');
  });
});
