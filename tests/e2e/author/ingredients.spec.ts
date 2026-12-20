import { randomUUID } from 'node:crypto';
import { expect, type Page } from '@playwright/test';
import { createMinimalDraft } from '../fixtures/recipes';
import { test } from '../fixtures/test';

/** A name no other test uses. */
function uniqueName(prefix: string): string {
  return `${prefix} ${randomUUID().slice(0, 8)}`;
}

async function searchCatalogue(page: Page, q: string): Promise<void> {
  await page.getByLabel('Zutaten durchsuchen').fill(q);
  await page.getByLabel('Zutaten durchsuchen').press('Enter');
  await expect(page).toHaveURL(new RegExp(`q=${encodeURIComponent(q).replaceAll('%20', '(\\+|%20)')}`));
}

async function chooseAisle(page: Page, label: string): Promise<void> {
  await page.getByRole('dialog').getByRole('combobox', { name: 'Abteilung' }).click();
  await page.getByRole('option', { name: label }).click();
}

async function createIngredient(page: Page, name: string): Promise<void> {
  await page.getByRole('button', { name: 'Neue Zutat' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Name').fill(name);
  await chooseAisle(page, 'Sonstiges');
  await dialog.getByRole('button', { name: 'Speichern' }).click();
  await expect(dialog).toBeHidden();
}

test('the author creates an ingredient with density, piece weight and nutrition, and edits it', async ({ authorPage: page }) => {
  const name = uniqueName('Testmehl');
  await page.goto('/verwaltung/zutaten');

  await page.getByRole('button', { name: 'Neue Zutat' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Name').fill(name);
  await chooseAisle(page, 'Trockenwaren & Backen');
  await dialog.getByLabel('Dichte in g/ml').fill('0,53');
  await dialog.getByLabel('Gramm pro Packung').fill('1000');
  await dialog.getByLabel('Kalorien in kcal').fill('364');
  await dialog.getByLabel('Eiweiß in g').fill('10,3');
  await dialog.getByLabel('Fett in g').fill('1');
  await dialog.getByLabel('Kohlenhydrate in g').fill('76,3');
  await dialog.getByRole('button', { name: 'Speichern' }).click();
  await expect(dialog).toBeHidden();

  await searchCatalogue(page, name);
  const row = page.getByRole('row', { name: new RegExp(name) });
  await expect(row.getByRole('cell')).toHaveText([name, 'Trockenwaren & Backen', '0', 'ja', /Bearbeiten/]);

  await row.getByRole('button', { name: 'Bearbeiten' }).click();
  await expect(dialog.getByLabel('Dichte in g/ml')).toHaveValue('0,53');
  await expect(dialog.getByLabel('Gramm pro Packung')).toHaveValue('1000');
  await expect(dialog.getByLabel('Eiweiß in g')).toHaveValue('10,3');
  const renamed = `${name} Type 405`;
  await dialog.getByLabel('Name').fill(renamed);
  await chooseAisle(page, 'Sonstiges');
  await dialog.getByRole('button', { name: 'Speichern' }).click();
  await expect(dialog).toBeHidden();

  await expect(
    page
      .getByRole('row', { name: new RegExp(renamed) })
      .getByRole('cell')
      .nth(1),
  ).toHaveText('Sonstiges');
});

test('a second ingredient with the same name is refused', async ({ authorPage: page }) => {
  const name = uniqueName('Doppelt');
  await page.goto('/verwaltung/zutaten');
  await createIngredient(page, name);

  await page.getByRole('button', { name: 'Neue Zutat' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Name').fill(name.toUpperCase());
  await chooseAisle(page, 'Sonstiges');
  await dialog.getByRole('button', { name: 'Speichern' }).click();

  await expect(dialog.getByRole('alert')).toHaveText(`Die Zutat „${name.toUpperCase()}“ gibt es schon.`);
});

test('merging folds one ingredient into the other', async ({ authorPage: page }) => {
  const tag = `z${randomUUID().slice(0, 8)}`;
  const keep = `Puderzucker ${tag}`;
  const remove = `Staubzucker ${tag}`;
  await page.goto('/verwaltung/zutaten');
  await createIngredient(page, keep);
  await createIngredient(page, remove);
  await searchCatalogue(page, tag);

  await page
    .getByRole('row', { name: new RegExp(remove) })
    .getByRole('button', { name: 'Zusammenführen mit …' })
    .click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Zutat suchen').fill(keep);
  await dialog.getByRole('button', { name: keep }).click();
  await expect(dialog).toContainText(`„${remove}“ wird gelöscht. Alle Rezeptzutaten gehen an „${keep}“.`);
  await dialog.getByRole('button', { name: 'Zusammenführen' }).click();
  await expect(dialog).toBeHidden();

  await expect(page.getByRole('row', { name: new RegExp(keep) })).toBeVisible();
  await expect(page.getByRole('row', { name: new RegExp(remove) })).toHaveCount(0);
});

test('an unused ingredient is deleted after confirming', async ({ authorPage: page }) => {
  const name = uniqueName('Wegwerfzutat');
  await page.goto('/verwaltung/zutaten');
  await createIngredient(page, name);
  await searchCatalogue(page, name);

  await page
    .getByRole('row', { name: new RegExp(name) })
    .getByRole('button', { name: 'Löschen' })
    .click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Löschen' }).click();

  await expect(page.getByText(`Keine Zutat passt zu „${name}“.`)).toBeVisible();
});

test('suggestIngredients answers at most 10 matches, names starting with the query first', async ({ authorPage: page }) => {
  // Lower case only: the query is folded, and the prefix match must sort last alphabetically.
  const token = `zmehl${randomUUID().slice(0, 6)}`;
  await page.goto('/verwaltung/zutaten');
  for (const name of [...'ABCDEFGHIJK'].map((letter) => `${letter}-Weizen${token}`)) await createIngredient(page, name);
  await createIngredient(page, token);
  await searchCatalogue(page, token);

  await page
    .getByRole('row', { name: new RegExp(`^${token}`) })
    .getByRole('button', { name: 'Zusammenführen mit …' })
    .click();
  const [response] = await Promise.all([
    page.waitForResponse((r) => r.url().includes('/_serverFn/') && r.request().method() === 'GET' && r.url().includes(token)),
    page.getByRole('dialog').getByLabel('Zutat suchen').fill(token),
  ]);
  const body = await response.text();

  // Every returned name contains the token once; the answer holds 10 of the 12.
  expect(body.split(token).length - 1).toBe(10);
  expect(body.indexOf(`"${token}"`)).toBeGreaterThan(-1);
  expect(body.indexOf(`"${token}"`)).toBeLessThan(body.indexOf(`A-Weizen${token}`));
});

test('the search ignores case and spelled-out umlauts', async ({ authorPage: page }) => {
  const name = `Bärlauch ${randomUUID().slice(0, 8)}`;
  await page.goto('/verwaltung/zutaten');
  await createIngredient(page, name);

  await searchCatalogue(page, name.replace('Bä', 'BAE'));

  await expect(page.getByRole('row', { name: new RegExp(name) })).toBeVisible();
});

test('an ingredient a recipe uses cannot be deleted; the refusal names the recipe', async ({ authorPage: page }) => {
  // Fills a recipe through the editor.
  test.slow();
  const name = uniqueName('Verwendet');
  const title = uniqueName('Rezept mit Zutat');
  await page.goto('/verwaltung/zutaten');
  await createIngredient(page, name);
  await createMinimalDraft(page, title, [{ ingredient: name }]);

  await page.goto('/verwaltung/zutaten');
  await searchCatalogue(page, name);
  const row = page.getByRole('row', { name: new RegExp(name) });
  await expect(row.getByRole('cell').nth(2)).toHaveText('1');
  await row.getByRole('button', { name: 'Löschen' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Löschen' }).click();

  await expect(page.getByRole('alertdialog').getByRole('alert')).toHaveText(`Diese Zutat steckt noch in diesem Rezept: ${title}.`);
});

test('merging two ingredients of the same recipe keeps both lines with the remaining one', async ({ authorPage: page }) => {
  // Fills a recipe through the editor.
  test.slow();
  const tag = `z${randomUUID().slice(0, 8)}`;
  const keep = `Rohrzucker ${tag}`;
  const remove = `Brauner Zucker ${tag}`;
  await page.goto('/verwaltung/zutaten');
  await createIngredient(page, keep);
  await createIngredient(page, remove);
  const { slug } = await createMinimalDraft(page, uniqueName('Zuckerrezept'), [
    { ingredient: keep, amount: '100', unit: 'g' },
    { ingredient: remove, amount: '50', unit: 'g' },
  ]);

  await page.goto('/verwaltung/zutaten');
  await searchCatalogue(page, tag);
  await page
    .getByRole('row', { name: new RegExp(remove) })
    .getByRole('button', { name: 'Zusammenführen mit …' })
    .click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Zutat suchen').fill(keep);
  await dialog.getByRole('button', { name: keep }).click();
  await dialog.getByRole('button', { name: 'Zusammenführen' }).click();
  await expect(dialog).toBeHidden();

  await page.goto(`/rezepte/${slug}`);
  await expect(page.getByRole('region', { name: 'Zutaten' }).getByRole('listitem')).toHaveText([
    new RegExp(`^100 g\\s*${keep}$`),
    new RegExp(`^50 g\\s*${keep}$`),
  ]);
});

test('a page past the last shows the last page, and an unreadable page the first', async ({ authorPage: page }) => {
  await page.goto('/verwaltung/zutaten?seite=9999');
  await expect(page.getByText(/^Seite (\d+) von \1$/)).toBeVisible();
  await expect(page.getByRole('row')).not.toHaveCount(0);
  await expect(page.getByText('Der Katalog ist noch leer.')).toHaveCount(0);

  await page.goto('/verwaltung/zutaten?seite=abc');
  await expect(page.getByRole('heading', { level: 1, name: 'Zutaten' })).toBeVisible();
  await expect(page.getByText(/^Seite 1 von \d+$/)).toBeVisible();
});
