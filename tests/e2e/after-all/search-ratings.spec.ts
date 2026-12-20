import { randomUUID } from 'node:crypto';
import { expect, type Page } from '@playwright/test';
import { category, recipe } from '../../../src/db/schema';
import { publishFixtureRecipe, resultTitles, searchToken } from '../fixtures/search';
import { test } from '../fixtures/test';

/**
 * Runs in the `after-all` project, after every other spec: it rates recipes
 * and adds published recipes outside the editor, and the ratings spec relies on
 * being the only one that moves the mean Bewertung of the published recipes.
 */
test.describe.configure({ mode: 'serial', timeout: 90_000 });

const token = searchToken();
const RATED_HIGH = 'Linsencurry';
const RATED_LOW = 'Gemüsereis';
const UNRATED = 'Bohnensalat';

test.beforeAll(async ({ browser, authorState, memberState }) => {
  test.setTimeout(240_000);
  const author = await browser.newContext({ storageState: authorState });
  const authorPage = await author.newPage();
  const slugs: Record<string, string> = {};
  // Published in this order, so "neu" lists them the other way round.
  for (const title of [RATED_HIGH, RATED_LOW, UNRATED]) {
    const { slug } = await publishFixtureRecipe(authorPage, {
      title,
      summary: `Für die Woche. ${token}`,
      category: 'Hauptgericht',
      difficulty: 'einfach',
      prepMinutes: 10,
      cookMinutes: 20,
      lines: [{ ingredient: 'Salz' }],
    });
    slugs[title] = slug;
  }
  await author.close();

  const member = await browser.newContext({ storageState: memberState });
  const memberPage = await member.newPage();
  for (const [title, stars] of [
    [RATED_HIGH, 5],
    [RATED_LOW, 2],
  ] as const) {
    await memberPage.goto(`/rezepte/${slugs[title]}`);
    const star = memberPage.getByRole('group', { name: 'Deine Bewertung' }).getByRole('button', { name: `${stars} von 5 Sternen` });
    await star.click();
    await expect(star).toHaveAttribute('aria-pressed', 'true');
  }
  await member.close();
});

async function search(page: Page, params: string): Promise<void> {
  await page.goto(`/rezepte?q=${token}&${params}`);
  await expect(page.getByRole('heading', { level: 1, name: 'Rezepte' })).toBeVisible();
}

test('minimum stars keep recipes rated at least that well; an unrated recipe drops out', async ({ page }) => {
  await search(page, 'sortierung=neu');
  await expect(resultTitles(page)).toHaveText([UNRATED, RATED_LOW, RATED_HIGH]);
  await search(page, 'sortierung=neu&minSterne=1');
  await expect(resultTitles(page)).toHaveText([RATED_LOW, RATED_HIGH]);
  await search(page, 'sortierung=neu&minSterne=3');
  await expect(resultTitles(page)).toHaveText([RATED_HIGH]);
});

test('"beliebt" follows the popularity score', async ({ page }) => {
  // 5 and 2 stars put the mean at 3.5: the 5 lies above it, the unrated recipe at it, the 2 below.
  await search(page, 'sortierung=beliebt');
  await expect(resultTitles(page)).toHaveText([RATED_HIGH, UNRATED, RATED_LOW]);
});

test('the home page shows the popular recipes, rated ones only', async ({ page }) => {
  await page.goto('/');
  const popular = page.getByRole('region', { name: 'Beliebt' });
  await expect(popular.getByRole('heading', { level: 3 })).toHaveText([RATED_HIGH, RATED_LOW]);
});

test('30 recipes make two pages of 24 and 6; a page past the last shows the last', async ({ page, db }) => {
  // 30 recipes through the editor would take minutes; the list only reads the recipe rows.
  const name = `Seitenprobe ${randomUUID().slice(0, 8)}`;
  const slug = name.toLowerCase().replace(' ', '-');
  const categoryId = randomUUID();
  await db.insert(category).values({ id: categoryId, name, slug, position: 1000 });
  await db.insert(recipe).values(
    Array.from({ length: 30 }, (_, i) => ({
      id: randomUUID(),
      slug: `${slug}-${i + 1}`,
      title: `${name} Nr. ${i + 1}`,
      summary: 'Für die Seiten.',
      baseServings: 2,
      difficulty: 'easy' as const,
      categoryId,
      status: 'published' as const,
      publishedAt: new Date(Date.UTC(2026, 0, 1, 0, i)),
    })),
  );

  await page.goto(`/rezepte?kategorie=${slug}`);
  await expect(page.getByRole('heading', { level: 2, name: '30 Rezepte' })).toBeVisible();
  await expect(resultTitles(page)).toHaveCount(24);
  await expect(resultTitles(page).first()).toHaveText(`${name} Nr. 30`);
  const pages = page.getByRole('navigation', { name: 'Seiten' });
  await expect(pages).toContainText('Seite 1 von 2');

  await pages.getByRole('link', { name: 'Weiter' }).click();
  await expect(page).toHaveURL(/seite=2/);
  await expect(resultTitles(page)).toHaveCount(6);
  await expect(resultTitles(page).last()).toHaveText(`${name} Nr. 1`);
  await expect(pages).toContainText('Seite 2 von 2');

  await page.goto(`/rezepte?kategorie=${slug}&seite=9`);
  await expect(resultTitles(page)).toHaveCount(6);
  await expect(page.getByRole('status').filter({ hasText: 'ignoriert' })).toContainText('Seite');
});
