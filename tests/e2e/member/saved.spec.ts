import { randomUUID } from 'node:crypto';
import { expect, type Page } from '@playwright/test';
import { registerAndVerify, uniqueEmail } from '../fixtures/accounts';
import { publishNewRecipe } from '../fixtures/recipes';
import { test } from '../fixtures/test';

/**
 * One published recipe, built once through the editor. Every test registers
 * its own members, so their Merklisten and Notizen start empty.
 */
test.describe.configure({ mode: 'serial', timeout: 90_000 });

const title = `Apfelstrudel ${randomUUID().slice(0, 8)}`;
let slug = '';
let recipeId = '';

test.beforeAll(async ({ browser, authorState }) => {
  test.setTimeout(120_000);
  const context = await browser.newContext({ storageState: authorState });
  ({ id: recipeId, slug } = await publishNewRecipe(await context.newPage(), title));
  await context.close();
});

function saveButton(page: Page) {
  return page.getByRole('button', { name: /^(Merken|Gemerkt)$/ });
}

function noteSection(page: Page) {
  return page.getByRole('region', { name: 'Deine Notiz' });
}

function card(page: Page) {
  return page.getByRole('link', { name: new RegExp(title) });
}

test('a member saves a recipe, the header counts it, and removes it again on the page and on the Merkliste', async ({ page, mailbox }) => {
  await registerAndVerify(page, mailbox, uniqueEmail('merkliste'));
  await page.goto(`/rezepte/${slug}`);
  await expect(page.getByRole('link', { name: 'Merkliste (0)' })).toBeVisible();

  await saveButton(page).click();
  await expect(saveButton(page)).toHaveText('Gemerkt');
  await expect(saveButton(page)).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByRole('link', { name: 'Merkliste (1)' })).toBeVisible();

  await page.reload();
  await expect(saveButton(page)).toHaveText('Gemerkt');
  await saveButton(page).click();
  await expect(saveButton(page)).toHaveText('Merken');
  await expect(page.getByRole('link', { name: 'Merkliste (0)' })).toBeVisible();
  await page.reload();
  await expect(saveButton(page)).toHaveText('Merken');

  await saveButton(page).click();
  await expect(page.getByRole('link', { name: 'Merkliste (1)' })).toBeVisible();
  await page.getByRole('link', { name: 'Merkliste (1)' }).click();
  await expect(page).toHaveURL('/merkliste');
  await expect(page.getByRole('heading', { level: 1, name: 'Merkliste' })).toBeVisible();
  await expect(card(page)).toBeVisible();

  await page.getByRole('button', { name: `Entfernen: ${title}` }).click();
  await expect(card(page)).toHaveCount(0);
  await expect(page.getByText('Deine Merkliste ist leer')).toBeVisible();
  await expect(page.getByRole('link', { name: 'Zu den Rezepten' })).toHaveAttribute('href', '/rezepte');
  await expect(page.getByRole('link', { name: 'Merkliste (0)' })).toBeVisible();

  // Back to the recipe inside the app: the page must not show the entry from before the removal.
  await page.goBack();
  await expect(page.getByRole('heading', { level: 1, name: title })).toBeVisible();
  await expect(saveButton(page)).toHaveText('Merken');
  await expect(saveButton(page)).toHaveAttribute('aria-pressed', 'false');
});

test('on a phone the Merkliste link sits in the menu and nothing scrolls sideways', async ({ page, mailbox }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await registerAndVerify(page, mailbox, uniqueEmail('merkliste-handy'));
  await page.goto(`/rezepte/${slug}`);
  await saveButton(page).click();
  await expect(saveButton(page)).toHaveText('Gemerkt');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);

  await page.getByRole('button', { name: 'Menü', exact: true }).click();
  await page.getByRole('dialog').getByRole('link', { name: 'Merkliste (1)' }).click();
  await expect(card(page)).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
});

test('a member writes, edits and deletes a private Notiz that a second member never sees', async ({
  page: memberA,
  emptyPage: memberB,
  mailbox,
}) => {
  await registerAndVerify(memberA, mailbox, uniqueEmail('notiz-a'));
  await registerAndVerify(memberB, mailbox, uniqueEmail('notiz-b'));
  await memberA.goto(`/rezepte/${slug}`);
  const note = noteSection(memberA);

  await note.getByRole('button', { name: 'Notiz hinzufügen' }).click();
  await note.getByLabel('Notiz').fill('Weniger Zucker,\nmehr Zimt.');
  await note.getByRole('button', { name: 'Speichern' }).click();
  await expect(note.getByText('Weniger Zucker,')).toBeVisible();
  await memberA.reload();
  await expect(note.getByText('Weniger Zucker,')).toBeVisible();
  await expect(note.getByText('mehr Zimt.')).toBeVisible();

  await memberB.goto(`/rezepte/${slug}`);
  await expect(noteSection(memberB).getByRole('button', { name: 'Notiz hinzufügen' })).toBeVisible();
  await expect(memberB.getByText('Weniger Zucker,')).toHaveCount(0);

  await note.getByRole('button', { name: 'Bearbeiten' }).click();
  await expect(note.getByLabel('Notiz')).toHaveValue('Weniger Zucker,\nmehr Zimt.');
  await note.getByLabel('Notiz').fill('Nur halb so viel Zucker.');
  await note.getByRole('button', { name: 'Abbrechen' }).click();
  await expect(note.getByText('Weniger Zucker,')).toBeVisible();
  await note.getByRole('button', { name: 'Bearbeiten' }).click();
  await note.getByLabel('Notiz').fill('Nur halb so viel Zucker.');
  await note.getByRole('button', { name: 'Speichern' }).click();
  await expect(note.getByText('Nur halb so viel Zucker.')).toBeVisible();
  await memberA.reload();
  await expect(note.getByText('Nur halb so viel Zucker.')).toBeVisible();

  await note.getByRole('button', { name: 'Löschen' }).click();
  await expect(note.getByRole('button', { name: 'Notiz hinzufügen' })).toBeVisible();
  await memberA.reload();
  await expect(note.getByRole('button', { name: 'Notiz hinzufügen' })).toBeVisible();
  await expect(memberA.getByText('Nur halb so viel Zucker.')).toHaveCount(0);
});

test('a Notiz of 5001 characters shows a German error and is not stored', async ({ memberPage }) => {
  await memberPage.goto(`/rezepte/${slug}`);
  const note = noteSection(memberPage);
  await note.getByRole('button', { name: 'Notiz hinzufügen' }).click();
  await note.getByLabel('Notiz').fill('a'.repeat(5001));
  await note.getByRole('button', { name: 'Speichern' }).click();
  await expect(note.getByText('Deine Notiz darf höchstens 5000 Zeichen haben.')).toBeVisible();

  await memberPage.reload();
  await expect(note.getByRole('button', { name: 'Notiz hinzufügen' })).toBeVisible();
});

test('a visitor choosing "Merken" or "Notiz hinzufügen" is sent to sign in', async ({ page }) => {
  const back = `/anmelden?redirect=${encodeURIComponent(`/rezepte/${slug}`)}`;
  await page.goto(`/rezepte/${slug}`);
  await saveButton(page).click();
  await expect(page).toHaveURL(back);

  await page.goto(`/rezepte/${slug}`);
  await noteSection(page).getByRole('button', { name: 'Notiz hinzufügen' }).click();
  await expect(page).toHaveURL(back);
});

test('the author saves a recipe, keeps a Notiz and uses the Einkaufsliste, but gives no Bewertung', async ({ authorPage }) => {
  await authorPage.goto(`/rezepte/${slug}`);
  await expect(authorPage.getByRole('heading', { level: 1, name: title })).toBeVisible();
  await expect(authorPage.getByRole('region', { name: 'Deine Bewertung' })).toHaveCount(0);

  await saveButton(authorPage).click();
  await expect(saveButton(authorPage)).toHaveText('Gemerkt');
  await expect(authorPage.getByRole('link', { name: /^Merkliste \(\d+\)$/ })).toBeVisible();

  const note = noteSection(authorPage);
  await note.getByRole('button', { name: 'Notiz hinzufügen' }).click();
  await note.getByLabel('Notiz').fill('Für Gäste verdoppeln.');
  await note.getByRole('button', { name: 'Speichern' }).click();
  await authorPage.reload();
  await expect(note.getByText('Für Gäste verdoppeln.')).toBeVisible();
  await expect(saveButton(authorPage)).toHaveText('Gemerkt');

  await authorPage.goto('/merkliste');
  await expect(card(authorPage)).toBeVisible();
  await authorPage.getByRole('button', { name: 'Auf die Einkaufsliste' }).click();
  await authorPage.getByRole('dialog').getByRole('button', { name: 'Übernehmen' }).click();
  await expect(authorPage.getByRole('button', { name: 'Auf der Einkaufsliste (4 Portionen)' })).toBeVisible();
  await authorPage.getByRole('link', { name: 'Einkaufsliste', exact: true }).first().click();
  await expect(authorPage.getByRole('checkbox', { name: 'Weizenmehl 200 g' })).toBeVisible();
});

test('a saved recipe set back to draft leaves the Merkliste without an error and returns when published again', async ({
  page,
  authorPage,
  mailbox,
}) => {
  await registerAndVerify(page, mailbox, uniqueEmail('merkliste-entwurf'));
  await page.goto(`/rezepte/${slug}`);
  await saveButton(page).click();
  await expect(page.getByRole('link', { name: 'Merkliste (1)' })).toBeVisible();

  await authorPage.goto(`/verwaltung/rezepte/${recipeId}`);
  await authorPage.getByRole('button', { name: 'Zurück auf Entwurf' }).click();
  await expect(authorPage.getByRole('button', { name: 'Veröffentlichen' })).toBeVisible();

  await page.goto('/merkliste');
  await expect(page.getByRole('heading', { level: 1, name: 'Merkliste' })).toBeVisible();
  await expect(card(page)).toHaveCount(0);
  await expect(page.getByText('Deine Merkliste ist leer')).toBeVisible();
  await expect(page.getByRole('link', { name: 'Merkliste (0)' })).toBeVisible();

  await authorPage.getByRole('button', { name: 'Veröffentlichen' }).click();
  await expect(authorPage.getByRole('button', { name: 'Zurück auf Entwurf' })).toBeVisible();

  await page.reload();
  await expect(card(page)).toBeVisible();
  await expect(page.getByRole('link', { name: 'Merkliste (1)' })).toBeVisible();
});
