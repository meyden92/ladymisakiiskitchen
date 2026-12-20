import { expect, type Page } from '@playwright/test';
import { publishFixtureRecipe, resultTitles, searchToken } from '../fixtures/search';
import { test } from '../fixtures/test';

/**
 * Three published recipes, built once through the editor. Every search adds
 * `token`, which only their summaries contain, so the expected sets are exact
 * on the shared stack. The tests run in order: the last ones rename and delete.
 */
test.describe.configure({ mode: 'serial', timeout: 90_000 });

const token = searchToken();
const SOUP = 'Tomatensuppe';
const SPAETZLE = 'Käsespätzle';
const DUMPLINGS = 'Kartoffelklöße';
let spaetzleSlug = '';

test.beforeAll(async ({ browser, authorState }) => {
  test.setTimeout(240_000);
  const context = await browser.newContext({ storageState: authorState });
  const page = await context.newPage();
  await publishFixtureRecipe(page, {
    title: SOUP,
    summary: `Fruchtig, wärmt im Winter. ${token}`,
    category: 'Suppe',
    difficulty: 'einfach',
    prepMinutes: 10,
    cookMinutes: 20,
    tags: ['vegetarisch'],
    lines: [{ ingredient: 'Tomate', amount: '800', unit: 'g' }, { ingredient: 'Salz' }],
  });
  ({ slug: spaetzleSlug } = await publishFixtureRecipe(page, {
    title: SPAETZLE,
    summary: `Mit Bergkäse und Röstzwiebeln. ${token}`,
    category: 'Hauptgericht',
    difficulty: 'mittel',
    prepMinutes: 20,
    cookMinutes: 25,
    tags: ['vegetarisch', 'deftig'],
    lines: [
      { ingredient: 'Käse', amount: '200', unit: 'g', createIn: 'Kühlregal' },
      { ingredient: 'Ei', amount: '4', unit: 'Stück' },
    ],
  }));
  await publishFixtureRecipe(page, {
    title: DUMPLINGS,
    summary: `Lockere Klöße aus gekochten Kartoffeln. ${token}`,
    category: 'Beilage',
    difficulty: 'anspruchsvoll',
    prepMinutes: 30,
    cookMinutes: 40,
    restMinutes: 20,
    lines: [
      { ingredient: 'Kartoffel', amount: '1', unit: 'kg' },
      { ingredient: 'Kloßmehl', amount: '50', unit: 'g', createIn: 'Trockenwaren & Backen' },
    ],
  });
  await context.close();
});

/** Opens `/rezepte` with `search` plus the token and waits for the results. */
async function search(page: Page, params: Record<string, string | string[]> = {}): Promise<void> {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries({ ...params, q: `${params.q ?? ''} ${token}`.trim() })) {
    for (const entry of [value].flat()) query.append(key, entry);
  }
  const response = await page.goto(`/rezepte?${query}`);
  expect(response?.status()).toBe(200);
  await expect(page.getByRole('heading', { level: 1, name: 'Rezepte' })).toBeVisible();
}

async function expectResults(page: Page, titles: string[]): Promise<void> {
  if (titles.length === 0) {
    await expect(page.getByText('Keine Rezepte gefunden')).toBeVisible();
    return;
  }
  await expect(resultTitles(page)).toHaveText(titles);
}

test('the full-text search finds inflected forms, umlauts spelled out and words from ingredients and summaries', async ({ page }) => {
  await search(page, { q: 'Tomaten' });
  await expectResults(page, [SOUP]);

  for (const q of ['Käse', 'Kaese', 'KÄSE']) {
    await search(page, { q });
    await expectResults(page, [SPAETZLE]);
  }

  for (const q of ['Klöße', 'Kloß']) {
    await search(page, { q });
    await expectResults(page, [DUMPLINGS]);
  }

  // Stop words with umlauts („für“) drop out of the query like the others („den“).
  await search(page, { q: 'Tomaten für den Winter' });
  await expectResults(page, [SOUP]);
});

test('special characters in the search term answer a normal page', async ({ page }) => {
  for (const q of ['"Käse', 'Käse & Ei', 'Käse:*', '!Käse', '"', '&:!']) {
    await search(page, { q });
    await expect(page.getByRole('alert')).toHaveCount(0);
  }
  await search(page, { q: 'Käse & Ei' });
  await expectResults(page, [SPAETZLE]);
});

test('the filters narrow the results and combine', async ({ page }) => {
  await search(page, { kategorie: 'suppe' });
  await expectResults(page, [SOUP]);

  await search(page, { tags: 'vegetarisch', sortierung: 'schnell' });
  await expectResults(page, [SOUP, SPAETZLE]);
  // Both tags: only the recipe carrying both.
  await search(page, { tags: ['vegetarisch', 'deftig'] });
  await expectResults(page, [SPAETZLE]);

  await search(page, { maxMinuten: '45', sortierung: 'schnell' });
  await expectResults(page, [SOUP, SPAETZLE]);
  await search(page, { maxMinuten: '30' });
  await expectResults(page, [SOUP]);

  await search(page, { schwierigkeit: 'anspruchsvoll' });
  await expectResults(page, [DUMPLINGS]);

  await search(page, { tags: 'vegetarisch', schwierigkeit: 'einfach', kategorie: 'hauptgericht' });
  await expectResults(page, []);
});

test('a minimum of stars leaves out recipes without Bewertung', async ({ page }) => {
  // No spec but the ratings spec rates (it relies on that), so these three stay unrated.
  await search(page);
  await expect(resultTitles(page)).toHaveCount(3);
  await search(page, { minSterne: '1' });
  await expectResults(page, []);
});

test('"schnell" sorts by total time, shortest first', async ({ page }) => {
  await search(page, { sortierung: 'schnell' });
  await expectResults(page, [SOUP, SPAETZLE, DUMPLINGS]);
});

test('the filter bar writes the search into the URL; reload and back restore it', async ({ page }) => {
  await search(page);
  const sidebar = page.getByRole('complementary', { name: 'Filter' });
  await sidebar.getByRole('button', { name: 'vegetarisch' }).click();
  await expect(page).toHaveURL(/tags=/);
  await expect(resultTitles(page)).toHaveCount(2);
  await sidebar.getByRole('combobox', { name: 'Kategorie' }).click();
  await page.getByRole('option', { name: 'Suppe' }).click();
  await expect(page).toHaveURL(/kategorie=suppe/);
  await expectResults(page, [SOUP]);

  await page.reload();
  await expectResults(page, [SOUP]);
  await expect(sidebar.getByRole('button', { name: 'vegetarisch' })).toHaveAttribute('aria-pressed', 'true');

  await page.goBack();
  await expect(page).not.toHaveURL(/kategorie=/);
  await expect(resultTitles(page)).toHaveCount(2);
  await page.goForward();
  await expectResults(page, [SOUP]);
});

test('typing in the search field searches after a pause', async ({ page }) => {
  await search(page);
  await page.getByLabel('Rezepte durchsuchen').fill(`Klöße ${token}`);
  await expect(page).toHaveURL(/q=/);
  await expectResults(page, [DUMPLINGS]);
});

test('"Was kann ich kochen?" keeps recipes with every chosen ingredient and none of the excluded', async ({ page }) => {
  await search(page);
  const cook = page.getByRole('region', { name: 'Was kann ich kochen?' });
  await cook.getByRole('combobox', { name: 'Muss enthalten' }).fill('Tomat');
  await cook.getByRole('option', { name: 'Tomate', exact: true }).click();
  await expectResults(page, [SOUP]);
  await expect(cook.getByRole('list', { name: 'Muss enthalten' })).toHaveText('Tomate');

  await cook.getByRole('button', { name: 'Tomate entfernen aus „Muss enthalten“' }).click();
  await cook.getByRole('combobox', { name: 'Darf nicht enthalten' }).fill('Käse');
  await cook.getByRole('option', { name: 'Käse', exact: true }).click();
  await expect(resultTitles(page)).toHaveCount(2);
  await expect(resultTitles(page)).not.toContainText([SPAETZLE]);

  // The same ingredient on both sides cannot match anything.
  await cook.getByRole('combobox', { name: 'Muss enthalten' }).fill('Käse');
  await cook.getByRole('option', { name: 'Käse', exact: true }).click();
  await expect(page.getByRole('alert')).toHaveText('Eine Zutat kann nicht gleichzeitig enthalten und ausgeschlossen sein.');
  await expect(resultTitles(page)).toHaveCount(0);

  // The chips keep their names after a reload, from the URL alone.
  await page.reload();
  await expect(cook.getByRole('list', { name: 'Darf nicht enthalten' })).toHaveText('Käse');
  await expect(page.getByRole('alert')).toBeVisible();
});

test('the ingredient field of "Was kann ich kochen?" works from the keyboard and tells a screen reader what is listed', async ({
  page,
}) => {
  await search(page);
  const cook = page.getByRole('region', { name: 'Was kann ich kochen?' });
  const field = cook.getByRole('combobox', { name: 'Muss enthalten' });
  await expect(field).toHaveAttribute('aria-expanded', 'false');
  await expect(field).not.toHaveAttribute('aria-controls');

  // Nothing matches: no list, so nothing is announced as expanded.
  await field.fill('Qqxyz');
  await expect(field).toHaveAttribute('aria-expanded', 'false');

  await field.fill('Tomat');
  const options = page.getByRole('listbox').getByRole('option');
  await expect(options.filter({ hasText: /^Tomate$/ })).toBeVisible();
  await expect(field).toHaveAttribute('aria-expanded', 'true');
  await expect(field).toHaveAttribute('aria-controls', /.+/);

  await field.press('Escape');
  await expect(page.getByRole('listbox')).toBeHidden();
  await expect(field).toHaveAttribute('aria-expanded', 'false');

  await field.fill('Tomate');
  await expect(options.first()).toHaveText('Tomate');
  await field.press('ArrowDown');
  await expect(options.first()).toHaveAttribute('aria-selected', 'true');
  await field.press('Enter');
  await expect(cook.getByRole('list', { name: 'Muss enthalten' })).toHaveText('Tomate');
  await expectResults(page, [SOUP]);
});

test('a manipulated URL shows a normal page and says what it ignored', async ({ page }) => {
  const response = await page.goto(`/rezepte?q=${token}&seite=-1&minSterne=9&kategorie=gibtsnicht`);
  expect(response?.status()).toBe(200);
  await expect(page.getByRole('status').filter({ hasText: 'ignoriert' })).toHaveText(
    'Ein Teil der Suche in der Adresse passt nicht und wird ignoriert: Mindestbewertung, Seite, Kategorie.',
  );
  await expect(resultTitles(page)).toHaveCount(3);

  for (const garbage of [
    'seite=abc',
    'maxMinuten=17',
    'tags=%7B%7D',
    'mit=1&mit=2&mit=3&mit=4&mit=5&mit=6&mit=7&mit=8&mit=9&mit=10&mit=11',
  ]) {
    expect((await page.goto(`/rezepte?q=${token}&${garbage}`))?.status()).toBe(200);
    await expect(resultTitles(page)).toHaveCount(3);
  }
});

test('the notice about ignored parts shows once and leaves the address without a new history entry', async ({ page }) => {
  await page.goto('/');
  await page.goto(`/rezepte?q=${token}&minSterne=9`);
  const notice = page.getByRole('status').filter({ hasText: 'ignoriert' });
  await expect(notice).toHaveText('Ein Teil der Suche in der Adresse passt nicht und wird ignoriert: Mindestbewertung.');
  await expect(page).not.toHaveURL(/ignoriert/);
  await expect(resultTitles(page)).toHaveCount(3);

  await page.reload();
  await expect(resultTitles(page)).toHaveCount(3);
  await expect(notice).toHaveCount(0);
  await page.goBack();
  await expect(page).toHaveURL('/');
});

test('a forged notice parameter names nothing the address holds validly', async ({ page }) => {
  await page.goto(`/rezepte?q=${token}&ignoriert=${encodeURIComponent('["q"]')}`);
  await expect(resultTitles(page)).toHaveCount(3);
  await expect(page.getByRole('status').filter({ hasText: 'ignoriert' })).toHaveCount(0);
});

test('an unknown category is dropped from the address and does not count as a filter', async ({ page }) => {
  await page.goto(`/rezepte?q=${token}&kategorie=gibtsnicht`);
  await expect(page.getByRole('status').filter({ hasText: 'ignoriert' })).toHaveText(
    'Ein Teil der Suche in der Adresse passt nicht und wird ignoriert: Kategorie.',
  );
  await expect(page).not.toHaveURL(/kategorie/);
  await expect(resultTitles(page)).toHaveCount(3);
  await page.setViewportSize({ width: 360, height: 740 });
  await expect(page.getByRole('button', { name: 'Filter', exact: true })).toBeVisible();
});

test('the recipe page links its category and tags to the filtered list', async ({ page }) => {
  await page.goto(`/rezepte/${spaetzleSlug}`);
  // The main navigation lists every Kategorie on a recipe page too, so look only at the recipe's own link.
  await page.locator('#main-content').getByRole('link', { name: 'Hauptgericht' }).click();
  await expect(page).toHaveURL(/\/rezepte\?kategorie=hauptgericht/);
  // Other specs publish into „Hauptgericht“ too, so this recipe need not be on the first page.
  await expect(
    page.getByRole('complementary', { name: 'Filter' }).getByRole('combobox', { name: 'Kategorie' }).locator('[data-slot="select-value"]'),
  ).toHaveText('Hauptgericht');

  await page.goto(`/rezepte/${spaetzleSlug}`);
  await page.getByRole('list', { name: 'Tags' }).getByRole('link', { name: 'deftig' }).click();
  await expect(page).toHaveURL(/\/rezepte\?tags=/);
  await expect(page.getByRole('complementary', { name: 'Filter' }).getByRole('button', { name: 'deftig' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await expect(page.getByRole('link', { name: new RegExp(SPAETZLE) })).toBeVisible();
});

test('on a phone the filters open in a sheet that counts them, and nothing scrolls sideways', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await search(page, { tags: ['vegetarisch', 'deftig'], maxMinuten: '60' });

  expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
  await expect(page.getByRole('complementary', { name: 'Filter' })).toBeHidden();
  await page.getByRole('button', { name: 'Filter, 3 aktiv' }).click();
  const sheet = page.getByRole('dialog', { name: 'Filter' });
  await sheet.getByRole('button', { name: 'deftig' }).click();
  await expect(page).not.toHaveURL(/deftig/);
  await expect(sheet.getByRole('button', { name: 'deftig' })).toHaveAttribute('aria-pressed', 'false');
  await page.keyboard.press('Escape');
  await expect(page.getByRole('button', { name: 'Filter, 2 aktiv' })).toBeVisible();
});

test('the home page searches, offers the categories and shows the newest recipes', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('region', { name: 'Neueste Rezepte' }).getByRole('listitem')).not.toHaveCount(0);
  expect(await page.getByRole('region', { name: 'Neueste Rezepte' }).getByRole('listitem').count()).toBeLessThanOrEqual(6);

  await page.getByRole('region', { name: 'Kategorien' }).getByRole('link', { name: 'Beilage' }).click();
  await expect(page).toHaveURL(/\/rezepte\?kategorie=beilage/);

  await page.goto('/');
  await page.getByLabel('Rezepte durchsuchen').fill(`Kloß ${token}`);
  await page.getByLabel('Rezepte durchsuchen').press('Enter');
  await expect(page).toHaveURL(/\/rezepte\?q=/);
  await expectResults(page, [DUMPLINGS]);
});

test('after merging two ingredients the search finds the recipe under the kept name only', async ({ authorPage, page }) => {
  await search(page, { q: 'Weizenmehl' });
  await expectResults(page, []);

  await authorPage.goto('/verwaltung/zutaten?q=Klo%C3%9Fmehl');
  await authorPage
    .getByRole('row', { name: /^Kloßmehl/ })
    .getByRole('button', { name: 'Zusammenführen mit …' })
    .click();
  const dialog = authorPage.getByRole('dialog');
  await dialog.getByLabel('Zutat suchen').fill('Weizenmehl');
  // A suggestion names its Abteilung too.
  await dialog.getByRole('button', { name: /^Weizenmehl Trockenwaren/ }).click();
  await dialog.getByRole('button', { name: 'Zusammenführen' }).click();
  await expect(dialog).toBeHidden();

  await search(page, { q: 'Weizenmehl' });
  await expectResults(page, [DUMPLINGS]);
  await search(page, { q: 'Kloßmehl' });
  await expectResults(page, []);
});

test('after renaming an ingredient and renaming or deleting a tag the search finds the new names only', async ({ authorPage, page }) => {
  // The catalogue's „Tomate“, as the ticket names it; no other spec uses it.
  await authorPage.goto('/verwaltung/zutaten?q=Tomate');
  await authorPage
    .getByRole('row', { name: /^Tomate\b/ })
    .getByRole('button', { name: 'Bearbeiten' })
    .click();
  const dialog = authorPage.getByRole('dialog');
  await dialog.getByLabel('Name').fill('Paradeiser');
  await dialog.getByRole('button', { name: 'Speichern' }).click();
  await expect(dialog).toBeHidden();

  await search(page, { q: 'Paradeiser' });
  await expectResults(page, [SOUP]);
  await search(page, { q: 'Tomaten' });
  await expectResults(page, []);

  await authorPage.goto('/verwaltung/tags');
  await authorPage.getByRole('listitem').filter({ hasText: 'vegetarisch' }).getByRole('button', { name: 'Umbenennen' }).click();
  await authorPage.getByRole('dialog').getByLabel('Name').fill('fleischlos');
  await authorPage.getByRole('dialog').getByRole('button', { name: 'Speichern' }).click();
  await expect(authorPage.getByRole('dialog')).toBeHidden();

  await search(page, { q: 'fleischlos', sortierung: 'schnell' });
  await expectResults(page, [SOUP, SPAETZLE]);
  await search(page, { q: 'vegetarisch' });
  await expectResults(page, []);

  await search(page, { q: 'deftig' });
  await expectResults(page, [SPAETZLE]);
  await authorPage.getByRole('listitem').filter({ hasText: 'deftig' }).getByRole('button', { name: 'Löschen' }).click();
  await authorPage.getByRole('alertdialog').getByRole('button', { name: 'Löschen' }).click();
  // The open dialog hides the list from the accessibility tree; it closes once the deletion is stored.
  await expect(authorPage.getByRole('alertdialog')).toBeHidden();
  await expect(authorPage.getByRole('listitem').filter({ hasText: 'deftig' })).toHaveCount(0);

  await search(page, { q: 'deftig' });
  await expectResults(page, []);
});
