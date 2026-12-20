import { randomUUID } from 'node:crypto';
import { expect, type Locator, type Page } from '@playwright/test';
import { registerAndVerify, uniqueEmail } from '../fixtures/accounts';
import { addLine, addStep, type LineSpec, PHOTO, saveDraft, startRecipe, upload } from '../fixtures/recipes';
import { test } from '../fixtures/test';

/**
 * Two published recipes, built once through the editor:
 * A (4 Portionen): 200 g Weizenmehl, 1 EL Olivenöl, Salz ohne Menge.
 * B (2 Portionen): 2 EL Weizenmehl (the seed gives it a density), 1 Bund Petersilie, Salz ohne Menge.
 * Every test registers its own member, so each Einkaufsliste starts empty.
 */
test.describe.configure({ mode: 'serial', timeout: 120_000 });

const tag = randomUUID().slice(0, 8);
const titleA = `Brotzeit ${tag}`;
const titleB = `Kräuterpfannkuchen ${tag}`;
let slugA = '';
let slugB = '';
let idB = '';

async function publishRecipe(page: Page, title: string, baseServings: number, lines: LineSpec[]): Promise<{ id: string; slug: string }> {
  await startRecipe(page, title);
  await page.getByLabel('Grundportionenzahl').fill(String(baseServings));
  await upload(page, page.getByLabel('Titelfoto'), PHOTO);
  for (const line of lines) await addLine(page, line);
  await addStep(page, 'Alles verrühren.');
  const stored = await saveDraft(page);
  await page.getByRole('button', { name: 'Veröffentlichen' }).click();
  await expect(page.getByRole('button', { name: 'Zurück auf Entwurf' })).toBeVisible();
  return stored;
}

test.beforeAll(async ({ browser, authorState }) => {
  test.setTimeout(180_000);
  const context = await browser.newContext({ storageState: authorState });
  const page = await context.newPage();
  ({ slug: slugA } = await publishRecipe(page, titleA, 4, [
    { ingredient: 'Weizenmehl', amount: '200', unit: 'g' },
    { ingredient: 'Olivenöl', amount: '1', unit: 'EL' },
    { ingredient: 'Salz' },
  ]));
  ({ id: idB, slug: slugB } = await publishRecipe(page, titleB, 2, [
    { ingredient: 'Weizenmehl', amount: '2', unit: 'EL' },
    { ingredient: 'Petersilie', amount: '1', unit: 'Bund' },
    { ingredient: 'Salz' },
  ]));
  await context.close();
});

async function save(page: Page, slug: string): Promise<void> {
  await page.goto(`/rezepte/${slug}`);
  await page.getByRole('button', { name: 'Merken' }).click();
  await expect(page.getByRole('button', { name: 'Gemerkt' })).toBeVisible();
}

function savedCard(page: Page, title: string): Locator {
  return page.getByRole('listitem').filter({ has: page.getByRole('link', { name: new RegExp(title) }) });
}

/** Takes a recipe from the Merkliste onto the Einkaufsliste with `servings` Portionen; the dialog starts at the Grundportionenzahl. */
async function addFromSavedList(page: Page, title: string, baseServings: number, servings: number): Promise<void> {
  await page.goto('/merkliste');
  const card = savedCard(page, title);
  await card.getByRole('button', { name: 'Auf die Einkaufsliste' }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByRole('group', { name: 'Portionen' }).locator('output')).toHaveText(String(baseServings));
  const step = servings > baseServings ? 'Mehr Portionen' : 'Weniger Portionen';
  for (let i = 0; i < Math.abs(servings - baseServings); i++) await dialog.getByRole('button', { name: step }).click();
  await dialog.getByRole('button', { name: 'Übernehmen' }).click();
  await expect(dialog).toBeHidden();
  await expect(card.getByRole('button', { name: `Auf der Einkaufsliste (${servings} Portionen)` })).toBeVisible();
}

/** A member with A and B saved and both on the Einkaufsliste with 4 Portionen each. */
async function memberWithBothRecipes(page: Page, mailbox: Parameters<typeof registerAndVerify>[1], prefix: string): Promise<void> {
  await registerAndVerify(page, mailbox, uniqueEmail(prefix));
  await save(page, slugA);
  await save(page, slugB);
  await addFromSavedList(page, titleA, 4, 4);
  await addFromSavedList(page, titleB, 2, 4);
}

function aisle(page: Page, label: string): Locator {
  return page.getByRole('region', { name: label, exact: true });
}

/** The checkbox of a line, named by its ingredient or own entry and its amount. */
function line(page: Page, name: string): Locator {
  return page.getByRole('checkbox', { name: new RegExp(`^${name}\\b`) });
}

test('two recipes add up per ingredient, sorted by aisle, and follow a change of Portionen', async ({ page, mailbox }) => {
  await memberWithBothRecipes(page, mailbox, 'einkauf-summe');
  await page.getByRole('link', { name: 'Einkaufsliste', exact: true }).first().click();
  await expect(page).toHaveURL('/einkaufsliste');
  await expect(page.getByRole('heading', { level: 1, name: 'Einkaufsliste' })).toBeVisible();

  // 200 g + 4 EL × 15 ml × 0,528 g/ml = 231,7 g, shown rounded to 5 g.
  await expect(line(page, 'Weizenmehl')).toHaveAccessibleName('Weizenmehl 230 g');
  await expect(line(page, 'Petersilie')).toHaveAccessibleName('Petersilie 2 Bund');
  await expect(line(page, 'Salz')).toHaveCount(1);
  await expect(line(page, 'Salz')).toHaveAccessibleName('Salz');

  const headings = page.getByRole('heading', { level: 2 });
  await expect(headings.filter({ hasText: /^(Obst & Gemüse|Trockenwaren & Backen|Gewürze & Öle)$/ })).toHaveText([
    'Obst & Gemüse',
    'Trockenwaren & Backen',
    'Gewürze & Öle',
  ]);
  await expect(aisle(page, 'Obst & Gemüse').getByRole('checkbox')).toHaveCount(1);
  await expect(aisle(page, 'Gewürze & Öle').getByRole('checkbox')).toHaveCount(2);

  const chipA = page.getByRole('listitem').filter({ has: page.getByRole('link', { name: titleA }) });
  await chipA.getByRole('button', { name: 'Weniger Portionen' }).click();
  await chipA.getByRole('button', { name: 'Weniger Portionen' }).click();
  await expect(chipA.locator('output')).toHaveText('2');
  // 100 g + 31,7 g.
  await expect(line(page, 'Weizenmehl')).toHaveAccessibleName('Weizenmehl 130 g');
  await page.reload();
  await expect(line(page, 'Weizenmehl')).toHaveAccessibleName('Weizenmehl 130 g');
});

test('ticks stay after a reload, own entries go under „Sonstiges“, and the list empties partly or fully', async ({ page, mailbox }) => {
  await memberWithBothRecipes(page, mailbox, 'einkauf-haken');
  await page.goto('/einkaufsliste');

  await line(page, 'Weizenmehl').click();
  await expect(line(page, 'Weizenmehl')).toBeChecked();
  await page.reload();
  await expect(line(page, 'Weizenmehl')).toBeChecked();

  await page.getByLabel('Eintrag hinzufügen').fill('Spülmittel');
  await page.getByRole('button', { name: 'Hinzufügen' }).click();
  await expect(aisle(page, 'Sonstiges').getByRole('checkbox', { name: 'Spülmittel' })).toBeVisible();
  await expect(page.getByLabel('Eintrag hinzufügen')).toHaveValue('');
  await page.getByLabel('Eintrag hinzufügen').fill('Backpapier');
  await page.getByRole('button', { name: 'Hinzufügen' }).click();
  await page.getByRole('button', { name: 'Löschen: Backpapier' }).click();
  await expect(line(page, 'Backpapier')).toHaveCount(0);
  await line(page, 'Spülmittel').click();
  await expect(line(page, 'Spülmittel')).toBeChecked();

  await page.getByRole('button', { name: 'Abgehakte entfernen' }).click();
  await expect(line(page, 'Spülmittel')).toHaveCount(0);
  await expect(line(page, 'Weizenmehl')).not.toBeChecked();
  // The recipes stay: they are not tickable.
  await expect(line(page, 'Petersilie')).toHaveAccessibleName('Petersilie 2 Bund');

  await page.getByRole('button', { name: 'Liste leeren' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Liste leeren' }).click();
  await expect(page.getByText('Deine Einkaufsliste ist leer')).toBeVisible();
  await expect(page.getByRole('checkbox')).toHaveCount(0);
  await expect(page.getByRole('link', { name: 'Zur Merkliste' })).toHaveAttribute('href', '/merkliste');
  await page.reload();
  await expect(page.getByText('Deine Einkaufsliste ist leer')).toBeVisible();
});

test('a tick whose line left the list does not come back with a later recipe', async ({ page, mailbox }) => {
  await memberWithBothRecipes(page, mailbox, 'einkauf-haken-weg');
  await page.goto('/einkaufsliste');
  await line(page, 'Petersilie').click();
  await expect(line(page, 'Petersilie')).toBeChecked();

  const chipB = page.getByRole('listitem').filter({ has: page.getByRole('link', { name: titleB }) });
  await chipB.getByRole('button', { name: `Entfernen: ${titleB}` }).click();
  await expect(line(page, 'Petersilie')).toHaveCount(0);

  await addFromSavedList(page, titleB, 2, 4);
  await page.goto('/einkaufsliste');
  await expect(line(page, 'Petersilie')).toHaveAccessibleName('Petersilie 2 Bund');
  await expect(line(page, 'Petersilie')).not.toBeChecked();
});

test('on the recipe page a saved recipe goes on the list with the Portionen the page shows', async ({ page, mailbox }) => {
  await registerAndVerify(page, mailbox, uniqueEmail('einkauf-rezeptseite'));
  await page.goto(`/rezepte/${slugB}?portionen=6`);
  // Only for a recipe on the Merkliste.
  await expect(page.getByRole('button', { name: /Einkaufsliste/ })).toHaveCount(0);
  await page.getByRole('button', { name: 'Merken' }).click();

  await page.getByRole('button', { name: 'Auf die Einkaufsliste' }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByRole('group', { name: 'Portionen' }).locator('output')).toHaveText('6');
  await dialog.getByRole('button', { name: 'Übernehmen' }).click();
  await expect(page.getByRole('button', { name: 'Auf der Einkaufsliste (6 Portionen)' })).toBeVisible();

  await page.getByRole('link', { name: 'Einkaufsliste', exact: true }).first().click();
  await expect(line(page, 'Petersilie')).toHaveAccessibleName('Petersilie 3 Bund');
  const chipB = page.getByRole('listitem').filter({ has: page.getByRole('link', { name: titleB }) });
  await chipB.getByRole('button', { name: 'Mehr Portionen' }).click();
  await expect(line(page, 'Petersilie')).toHaveAccessibleName('Petersilie 3 ½ Bund');
  // Back on the recipe page inside the app, the button shows the new Portionen.
  await page.goBack();
  await expect(page.getByRole('button', { name: 'Auf der Einkaufsliste (7 Portionen)' })).toBeVisible();

  await page.getByRole('link', { name: 'Einkaufsliste', exact: true }).first().click();
  await chipB.getByRole('button', { name: `Entfernen: ${titleB}` }).click();
  await expect(page.getByText('Deine Einkaufsliste ist leer')).toBeVisible();
  await page.goBack();
  await expect(page.getByRole('button', { name: 'Auf die Einkaufsliste' })).toBeVisible();
});

test('a recipe set back to draft leaves the list without an error and returns with its Portionen', async ({
  page,
  authorPage,
  mailbox,
}) => {
  await memberWithBothRecipes(page, mailbox, 'einkauf-entwurf');

  await authorPage.goto(`/verwaltung/rezepte/${idB}`);
  await authorPage.getByRole('button', { name: 'Zurück auf Entwurf' }).click();
  await expect(authorPage.getByRole('button', { name: 'Veröffentlichen' })).toBeVisible();

  await page.goto('/einkaufsliste');
  await expect(page.getByRole('heading', { level: 1, name: 'Einkaufsliste' })).toBeVisible();
  await expect(line(page, 'Petersilie')).toHaveCount(0);
  await expect(page.getByRole('link', { name: titleB })).toHaveCount(0);
  await expect(line(page, 'Weizenmehl')).toHaveAccessibleName('Weizenmehl 200 g');

  await authorPage.getByRole('button', { name: 'Veröffentlichen' }).click();
  await expect(authorPage.getByRole('button', { name: 'Zurück auf Entwurf' })).toBeVisible();

  await page.reload();
  const chipB = page.getByRole('listitem').filter({ has: page.getByRole('link', { name: titleB }) });
  await expect(chipB.locator('output')).toHaveText('4');
  await expect(line(page, 'Petersilie')).toHaveAccessibleName('Petersilie 2 Bund');
});

test('merging a ticked ingredient into another adds both up under the kept one, still ticked', async ({ page, authorPage, mailbox }) => {
  const sugar = `Zucker ${tag}`;
  const caneSugar = `Rohrzucker ${tag}`;
  const titleC = `Zuckerkuchen ${tag}`;
  const titleD = `Rohrzuckerkekse ${tag}`;
  const { slug: slugC } = await publishRecipe(authorPage, titleC, 4, [
    { ingredient: sugar, amount: '100', unit: 'g', createIn: 'Trockenwaren & Backen' },
  ]);
  const { slug: slugD } = await publishRecipe(authorPage, titleD, 4, [
    { ingredient: caneSugar, amount: '50', unit: 'g', createIn: 'Trockenwaren & Backen' },
  ]);

  await registerAndVerify(page, mailbox, uniqueEmail('einkauf-zusammenfuehren'));
  await save(page, slugC);
  await save(page, slugD);
  await addFromSavedList(page, titleC, 4, 4);
  await addFromSavedList(page, titleD, 4, 4);
  await page.goto('/einkaufsliste');
  await line(page, sugar).click();
  await expect(line(page, sugar)).toBeChecked();

  await authorPage.goto(`/verwaltung/zutaten?q=${encodeURIComponent(sugar)}`);
  await authorPage
    .getByRole('row', { name: new RegExp(`^${sugar}`) })
    .getByRole('button', { name: 'Zusammenführen mit …' })
    .click();
  const dialog = authorPage.getByRole('dialog');
  await dialog.getByLabel('Zutat suchen').fill(caneSugar);
  await dialog.getByRole('button', { name: caneSugar }).click();
  await dialog.getByRole('button', { name: 'Zusammenführen' }).click();
  await expect(dialog).toBeHidden();

  await page.reload();
  await expect(page.getByRole('heading', { level: 1, name: 'Einkaufsliste' })).toBeVisible();
  await expect(line(page, sugar)).toHaveCount(0);
  await expect(line(page, caneSugar)).toHaveAccessibleName(`${caneSugar} 150 g`);
  await expect(line(page, caneSugar)).toBeChecked();
});

test('the author keeps an Einkaufsliste too and adds her own entry', async ({ authorPage }) => {
  const entry = `Backpapier ${tag}`;
  await authorPage.goto('/einkaufsliste');
  await authorPage.getByLabel('Eintrag hinzufügen').fill(entry);
  await authorPage.getByRole('button', { name: 'Hinzufügen' }).click();
  await expect(aisle(authorPage, 'Sonstiges').getByRole('checkbox', { name: entry })).toBeVisible();
  await authorPage.getByRole('button', { name: `Löschen: ${entry}` }).click();
  await expect(line(authorPage, entry)).toHaveCount(0);
});

test('on a phone nothing scrolls sideways and every line is a large touch target', async ({ page, mailbox }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await memberWithBothRecipes(page, mailbox, 'einkauf-handy');
  await page.getByRole('button', { name: 'Menü', exact: true }).click();
  await page.getByRole('dialog').getByRole('link', { name: 'Einkaufsliste' }).click();
  await expect(page).toHaveURL('/einkaufsliste');
  // The menu closes on the way, so the list behind it is usable.
  await expect(page.getByRole('dialog')).toBeHidden();
  await expect(line(page, 'Weizenmehl')).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);

  for (const name of ['Weizenmehl', 'Petersilie', 'Salz']) {
    // The row's label is what a finger hits: it ticks the box from anywhere on the row.
    const row = page.locator('label').filter({ has: line(page, name) });
    const box = await row.boundingBox();
    expect(box?.height).toBeGreaterThanOrEqual(44);
    expect(box?.width).toBeGreaterThanOrEqual(280);
  }
  await page
    .locator('label')
    .filter({ has: line(page, 'Salz') })
    .click({ position: { x: 200, y: 20 } });
  await expect(line(page, 'Salz')).toBeChecked();
});

test('the printed list shows only what is still to buy, without controls', async ({ page, mailbox }) => {
  await memberWithBothRecipes(page, mailbox, 'einkauf-druck');
  await page.goto('/einkaufsliste');
  await line(page, 'Petersilie').click();
  await expect(line(page, 'Petersilie')).toBeChecked();

  await page.evaluate(() => {
    window.print = () => document.body.setAttribute('data-printed', '');
  });
  await page.getByRole('button', { name: 'Drucken' }).click();
  await expect(page.locator('body')).toHaveAttribute('data-printed');

  await page.emulateMedia({ media: 'print' });
  // Petersilie was the only line of its Abteilung, so the whole Abteilung stays off the paper.
  await expect(line(page, 'Petersilie')).toBeHidden();
  await expect(page.getByRole('heading', { level: 2, name: 'Obst & Gemüse' })).toBeHidden();
  await expect(line(page, 'Weizenmehl')).toBeVisible();
  await expect(line(page, 'Salz')).toBeVisible();
  const chipA = page.getByRole('listitem').filter({ has: page.getByRole('link', { name: titleA }) });
  await expect(chipA.getByText('4 Portionen')).toBeVisible();
  for (const control of ['Drucken', 'Weniger Portionen', `Entfernen: ${titleA}`, 'Hinzufügen', 'Abgehakte entfernen', 'Liste leeren']) {
    await expect(page.getByRole('button', { name: control }).first()).toBeHidden();
  }
  await expect(page.getByLabel('Eintrag hinzufügen')).toBeHidden();
  await expect(page.getByRole('navigation').first()).toBeHidden();

  await page.emulateMedia({ media: 'screen' });
  await expect(chipA.getByText('4 Portionen')).toBeHidden();
});
