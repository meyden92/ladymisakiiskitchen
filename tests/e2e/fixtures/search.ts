import { randomInt } from 'node:crypto';
import { expect, type Locator, type Page } from '@playwright/test';
import { addLine, addStep, choose, type LineSpec, PHOTO, saveDraft, startRecipe, upload } from './recipes';

/**
 * A word no other recipe contains, letters only (the stemmer leaves it whole).
 * A spec puts it into the summaries of its recipes and adds it to every search,
 * so a search on the shared stack returns exactly that spec's recipes.
 */
export function searchToken(): string {
  return Array.from({ length: 10 }, () => String.fromCharCode(97 + randomInt(26))).join('');
}

export type FixtureRecipe = {
  title: string;
  summary: string;
  category: string;
  difficulty: 'einfach' | 'mittel' | 'anspruchsvoll';
  prepMinutes: number;
  cookMinutes: number;
  restMinutes?: number;
  tags?: string[];
  lines: LineSpec[];
};

/** Builds `recipe` in the editor with a cover photo and publishes it; returns its id and slug. */
export async function publishFixtureRecipe(page: Page, recipe: FixtureRecipe): Promise<{ id: string; slug: string }> {
  await startRecipe(page, recipe.title, recipe.category);
  const main = page.locator('main');
  await page.getByLabel('Kurzbeschreibung').fill(recipe.summary);
  await page.getByLabel('Arbeitszeit in Minuten').fill(String(recipe.prepMinutes));
  await page.getByLabel('Koch-/Backzeit in Minuten').fill(String(recipe.cookMinutes));
  if (recipe.restMinutes) await page.getByLabel('Ruhezeit in Minuten (optional)').fill(String(recipe.restMinutes));
  await choose(page, main, 'Schwierigkeit', recipe.difficulty);
  for (const tag of recipe.tags ?? []) {
    await page.getByLabel('Tag hinzufügen').fill(tag);
    await page.getByLabel('Tag hinzufügen').press('Enter');
  }
  await upload(page, page.getByLabel('Titelfoto'), PHOTO);
  for (const line of recipe.lines) await addLine(page, line);
  await addStep(page, 'Alles zubereiten und servieren.');
  const stored = await saveDraft(page);
  await page.getByRole('button', { name: 'Veröffentlichen' }).click();
  await expect(page.getByRole('button', { name: 'Zurück auf Entwurf' })).toBeVisible();
  return stored;
}

/** The result cards of `/rezepte`, as the titles in their order. */
export function resultTitles(page: Page): Locator {
  return page.getByRole('region', { name: /Rezepte?$/ }).getByRole('heading', { level: 3 });
}
