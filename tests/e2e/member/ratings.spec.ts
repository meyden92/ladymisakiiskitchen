import { randomUUID } from 'node:crypto';
import { expect, type Page } from '@playwright/test';
import { and, eq, sql } from 'drizzle-orm';
import { rating, recipe } from '../../../src/db/schema';
import { weightedRating } from '../../../src/libs/kitchen';
import { registerAndVerify, signIn, TEST_PASSWORD, uniqueEmail } from '../fixtures/accounts';
import type { TestDb } from '../fixtures/db';
import { addLine, addStep, PHOTO, saveDraft, startRecipe, upload } from '../fixtures/recipes';
import { test } from '../fixtures/test';

/**
 * One published recipe, built once through the editor. The tests run in order
 * in one worker and build on each other's Bewertungen, so a failure skips the
 * rest; no other spec rates.
 */
test.describe.configure({ mode: 'serial', timeout: 90_000 });

const title = `Erdbeerkuchen ${randomUUID().slice(0, 8)}`;
let slug = '';
let recipeId = '';

/** Builds a recipe with a photo in the editor and publishes it; `page` stays on its edit page. */
async function publishNewRecipe(page: Page, recipeTitle: string): Promise<{ id: string; slug: string }> {
  await startRecipe(page, recipeTitle);
  await upload(page, page.getByLabel('Titelfoto'), PHOTO);
  await addLine(page, { ingredient: 'Weizenmehl', amount: '200', unit: 'g' });
  await addStep(page, 'Den Teig kneten und backen.');
  const stored = await saveDraft(page);
  await page.getByRole('button', { name: 'Veröffentlichen' }).click();
  await expect(page.getByRole('button', { name: 'Zurück auf Entwurf' })).toBeVisible();
  return stored;
}

test.beforeAll(async ({ browser, authorState }) => {
  test.setTimeout(120_000);
  const context = await browser.newContext({ storageState: authorState });
  ({ id: recipeId, slug } = await publishNewRecipe(await context.newPage(), title));
  await context.close();
});

function star(page: Page, stars: number) {
  return page.getByRole('group', { name: 'Deine Bewertung' }).getByRole('button', { name: `${stars} von 5 Sternen` });
}

function average(page: Page) {
  return page.getByRole('img', { name: /^Durchschnittsbewertung/ });
}

/** Every published recipe's `popularity_score` is `weightedRating` over its own statistics and the mean of all Bewertungen of published recipes. */
async function expectPopularityFollowsRatings(db: TestDb) {
  const isPublished = eq(recipe.status, 'published');
  const [mean] = await db
    .select({ value: sql<number>`coalesce(avg(${rating.stars}), 0)`.mapWith(Number) })
    .from(rating)
    .innerJoin(recipe, and(eq(recipe.id, rating.recipeId), isPublished));
  const globalMean = mean?.value ?? 0;
  const rows = await db
    .select({ avg: recipe.ratingAvg, count: recipe.ratingCount, score: recipe.popularityScore })
    .from(recipe)
    .where(isPublished);
  expect(rows.length).toBeGreaterThan(0);
  for (const row of rows) expect(row.score).toBeCloseTo(weightedRating(row.avg ?? globalMean, row.count, globalMean), 9);
}

async function jsonLd(page: Page) {
  return JSON.parse((await page.locator('script[type="application/ld+json"]').textContent()) ?? '');
}

async function popularityOf(db: TestDb, id: string) {
  const [row] = await db.select({ score: recipe.popularityScore }).from(recipe).where(eq(recipe.id, id));
  return row?.score;
}

async function stats(db: TestDb) {
  const [row] = await db.select({ count: recipe.ratingCount, avg: recipe.ratingAvg }).from(recipe).where(eq(recipe.id, recipeId));
  return row;
}

test('members rate, change and withdraw; the page shows the Durchschnittsbewertung and popularity follows', async ({
  page: memberA,
  emptyPage: memberB,
  mailbox,
  db,
}) => {
  await registerAndVerify(memberA, mailbox, uniqueEmail('bewertung-a'));
  await registerAndVerify(memberB, mailbox, uniqueEmail('bewertung-b'));
  await memberA.goto(`/rezepte/${slug}`);
  await expect(memberA.getByText('Noch nicht bewertet')).toBeVisible();
  expect(await jsonLd(memberA)).not.toHaveProperty('aggregateRating');

  await star(memberA, 4).click();
  await expect(star(memberA, 4)).toHaveAttribute('aria-pressed', 'true');
  await expect(average(memberA)).toHaveText('4,0 ★ (1)');
  await memberB.goto(`/rezepte/${slug}`);
  await star(memberB, 2).click();
  await expect(average(memberB)).toHaveText('3,0 ★ (2)');
  await expectPopularityFollowsRatings(db);

  // A changes to 5 with the keyboard: Tab lands on the pressed star, the arrows move, Enter chooses.
  await memberA.reload();
  await expect(average(memberA)).toHaveText('3,0 ★ (2)');
  await memberA.getByRole('heading', { name: 'Deine Bewertung' }).click();
  await memberA.keyboard.press('Tab');
  await expect(star(memberA, 4)).toBeFocused();
  await memberA.keyboard.press('ArrowRight');
  await expect(star(memberA, 5)).toBeFocused();
  await memberA.keyboard.press('Enter');
  await expect(star(memberA, 5)).toHaveAttribute('aria-pressed', 'true');
  await expect(star(memberA, 4)).toHaveAttribute('aria-pressed', 'false');
  await expect(average(memberA)).toHaveText('3,5 ★ (2)');
  await expectPopularityFollowsRatings(db);

  await memberB.getByRole('button', { name: 'Bewertung zurückziehen' }).click();
  await expect(average(memberB)).toHaveText('5,0 ★ (1)');
  await expect(memberB.getByRole('button', { name: 'Bewertung zurückziehen' })).toHaveCount(0);
  await expect(star(memberB, 2)).toHaveAttribute('aria-pressed', 'false');
  expect(await stats(db)).toEqual({ count: 1, avg: 5 });
  await expectPopularityFollowsRatings(db);
});

test('the author sees no "Deine Bewertung" and her direct setRating call answers 403', async ({ memberPage, authorPage, db }) => {
  await authorPage.goto(`/rezepte/${slug}`);
  await expect(authorPage.getByRole('heading', { level: 1, name: title })).toBeVisible();
  await expect(authorPage.getByRole('heading', { name: 'Deine Bewertung' })).toHaveCount(0);

  await memberPage.goto(`/rezepte/${slug}`);
  const [call] = await Promise.all([
    memberPage.waitForRequest((request) => request.url().includes('/_serverFn/') && request.method() === 'POST'),
    star(memberPage, 3).click(),
  ]);
  await expect(average(memberPage)).toHaveText('4,0 ★ (2)');
  await memberPage.getByRole('button', { name: 'Bewertung zurückziehen' }).click();
  await expect(average(memberPage)).toHaveText('5,0 ★ (1)');
  const before = await stats(db);

  // The member's "rate 3" call, replayed with the author's session.
  const { cookie: _cookie, ...headers } = await call.allHeaders();
  const response = await authorPage.request.fetch(call.url(), { method: 'POST', headers, data: call.postDataBuffer() ?? undefined });

  expect(response.status()).toBe(403);
  expect(await stats(db)).toEqual(before);
});

test('an account deleted on a second device leaves Durchschnitt and Anzahl at once', async ({
  page,
  browser,
  emptyPage: visitor,
  mailbox,
  db,
}) => {
  const email = uniqueEmail('bewertung-loeschen');
  await registerAndVerify(page, mailbox, email);
  await page.goto(`/rezepte/${slug}`);
  await star(page, 1).click();
  await expect(average(page)).toHaveText('3,0 ★ (2)');
  await visitor.goto(`/rezepte/${slug}`);
  await expect(average(visitor)).toHaveText('3,0 ★ (2)');

  const secondDevice = await browser.newPage();
  await signIn(secondDevice, email, TEST_PASSWORD);
  await secondDevice.goto('/konto');
  await secondDevice.getByRole('button', { name: 'Konto löschen' }).click();
  const dialog = secondDevice.getByRole('alertdialog');
  await dialog.getByLabel('Passwort').fill(TEST_PASSWORD);
  await dialog.getByRole('button', { name: 'Endgültig löschen' }).click();
  await expect(secondDevice.getByRole('link', { name: 'Anmelden' })).toBeVisible();
  await secondDevice.close();

  await visitor.reload();
  await expect(average(visitor)).toHaveText('5,0 ★ (1)');
  expect(await stats(db)).toEqual({ count: 1, avg: 5 });
  await expectPopularityFollowsRatings(db);
});

test('JSON-LD carries aggregateRating and the recipe card shows the Durchschnittsbewertung', async ({ page }) => {
  // Left from the tests before: A's 5.
  await page.goto(`/rezepte/${slug}`);
  expect((await jsonLd(page)).aggregateRating).toEqual({
    '@type': 'AggregateRating',
    ratingValue: 5,
    ratingCount: 1,
    bestRating: 5,
    worstRating: 1,
  });

  await page.goto('/');
  const card = page.getByRole('link', { name: new RegExp(title) });
  await expect(card.getByRole('img', { name: /^Durchschnittsbewertung/ })).toHaveText('5,0 ★ (1)');
});

test('a visitor choosing a star is sent to sign in and comes back to the recipe', async ({ page, mailbox }) => {
  const email = uniqueEmail('bewertung-besuch');
  await registerAndVerify(page, mailbox, email);
  await page.context().clearCookies();

  await page.goto(`/rezepte/${slug}`);
  await star(page, 4).click();
  await expect(page).toHaveURL(`/anmelden?redirect=${encodeURIComponent(`/rezepte/${slug}`)}`);
  await page.getByLabel('E-Mail-Adresse').fill(email);
  await page.getByLabel('Passwort', { exact: true }).fill(TEST_PASSWORD);
  await page.getByRole('button', { name: 'Anmelden', exact: true }).click();
  await expect(page).toHaveURL(`/rezepte/${slug}`);
  await expect(page.getByRole('heading', { level: 1, name: title })).toBeVisible();
});

test('publishing and unpublishing recompute every score against the new mean', async ({ authorPage, db }) => {
  // Left from the tests before: A's 5 is the only Bewertung, so the mean of published recipes is 5, not the column default 0.
  const second = await publishNewRecipe(authorPage, `Erdbeertarte ${randomUUID().slice(0, 8)}`);
  expect(await popularityOf(db, second.id)).toBeCloseTo(5, 9);
  await expectPopularityFollowsRatings(db);

  // Taking the only rated recipe back to a draft leaves no Bewertung among the published ones: the mean falls to 0.
  await authorPage.goto(`/verwaltung/rezepte/${recipeId}`);
  await authorPage.getByRole('button', { name: 'Zurück auf Entwurf' }).click();
  await expect(authorPage.getByRole('button', { name: 'Veröffentlichen' })).toBeVisible();
  expect(await popularityOf(db, second.id)).toBeCloseTo(0, 9);
  await expectPopularityFollowsRatings(db);
});
