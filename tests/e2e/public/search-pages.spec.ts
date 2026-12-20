import { randomUUID } from 'node:crypto';
import { expect } from '@playwright/test';
import { and, asc, desc, eq, gte, sql } from 'drizzle-orm';
import { lockRatingStats } from '../../../src/db/queries/locks';
import { category, rating, recipe } from '../../../src/db/schema';
import { resultTitles } from '../fixtures/search';
import { test } from '../fixtures/test';

/**
 * 30 published recipes in a category of their own, so the page counts are
 * exact on the shared stack. Written past the editor: 30 recipes through it
 * would take minutes, and the list only reads the recipe rows.
 */
test.describe.configure({ mode: 'serial' });

const name = `Seitenprobe z${randomUUID().slice(0, 8)}`;
const slug = name.toLowerCase().replace(' ', '-');

test.beforeAll(async ({ db }) => {
  await db.transaction(async (tx) => {
    // Like a publish in the app: under the statistics lock, with the score every recipe without
    // Bewertung has (the mean of all Bewertungen of published recipes), so the ratings spec's
    // check that every score follows the Bewertungen holds at every moment.
    await lockRatingStats(tx);
    const [mean] = await tx
      .select({ value: sql<number>`coalesce(avg(${rating.stars}), 0)`.mapWith(Number) })
      .from(rating)
      .innerJoin(recipe, and(eq(recipe.id, rating.recipeId), eq(recipe.status, 'published')));
    const categoryId = randomUUID();
    await tx.insert(category).values({ id: categoryId, name, slug, position: sql`(select coalesce(max(position), -1) + 1 from category)` });
    await tx.insert(recipe).values(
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
        popularityScore: mean?.value ?? 0,
      })),
    );
  });
});

test('30 recipes make two pages of 24 and 6; a page past the last shows the last', async ({ page }) => {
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

test('Back after typing a search returns to the page before, and Forward to the search', async ({ page }) => {
  await page.goto(`/rezepte?kategorie=${slug}&seite=2`);
  await expect(resultTitles(page)).toHaveCount(6);
  await page.getByLabel('Rezepte durchsuchen').fill('Seitenprobe');
  await expect(page).toHaveURL(/q=Seitenprobe/);
  await expect(page).not.toHaveURL(/seite=/);

  await page.goBack();
  await expect(page).toHaveURL(/seite=2/);
  await expect(page.getByLabel('Rezepte durchsuchen')).toHaveValue('');
  // Longer than the field's 300 ms typing pause: it must not search again on its own.
  await page.waitForTimeout(1000);
  await expect(page).toHaveURL(/seite=2/);
  await expect(resultTitles(page)).toHaveCount(6);

  await page.goForward();
  await expect(page).toHaveURL(/q=Seitenprobe/);
  await expect(page.getByLabel('Rezepte durchsuchen')).toHaveValue('Seitenprobe');
});

test('"beliebt" lists the recipes in the order of their popularity score', async ({ page, db }) => {
  // Only the ratings spec rates, at its own pace; the expectation is read from the stored scores each time.
  await expect(async () => {
    const expected = await db
      .select({ title: recipe.title })
      .from(recipe)
      .where(eq(recipe.status, 'published'))
      .orderBy(desc(recipe.popularityScore), desc(recipe.publishedAt), asc(recipe.id))
      .limit(24);
    await page.goto('/rezepte?sortierung=beliebt');
    await expect(resultTitles(page)).toHaveText(
      expected.map((row) => row.title),
      { timeout: 2000 },
    );
  }).toPass();
});

test('the home page shows the most popular recipes with a Bewertung only', async ({ page, db }) => {
  await expect(async () => {
    const expected = await db
      .select({ title: recipe.title })
      .from(recipe)
      .where(and(eq(recipe.status, 'published'), gte(recipe.ratingCount, 1)))
      .orderBy(desc(recipe.popularityScore), desc(recipe.publishedAt), asc(recipe.id))
      .limit(6);
    await page.goto('/');
    const popular = page.getByRole('region', { name: 'Beliebt' });
    if (expected.length === 0) await expect(popular).toHaveCount(0, { timeout: 2000 });
    else
      await expect(popular.getByRole('heading', { level: 3 })).toHaveText(
        expected.map((row) => row.title),
        { timeout: 2000 },
      );
  }).toPass();
});
