import { randomUUID } from 'node:crypto';
import { expect, type Page } from '@playwright/test';
import { eq } from 'drizzle-orm';
import { rating, recipe, user } from '../../../src/db/schema';
import { followMailLink, register, registerAndVerify, signIn, uniqueEmail } from '../fixtures/accounts';
import type { TestDb } from '../fixtures/db';
import { createMinimalDraft } from '../fixtures/recipes';
import { test } from '../fixtures/test';

async function userIdOf(db: TestDb, email: string): Promise<string | undefined> {
  const [row] = await db.select({ id: user.id }).from(user).where(eq(user.email, email));
  return row?.id;
}

async function searchMembers(page: Page, email: string): Promise<void> {
  await page.goto('/verwaltung/mitglieder');
  await page.getByRole('searchbox', { name: 'Mitglieder durchsuchen' }).fill(email);
  await page.getByRole('button', { name: 'Suchen' }).click();
  await expect(page).toHaveURL(/q=/);
}

test('the author deletes a member and its Bewertung leaves the Durchschnitt', async ({ authorPage, page, emptyPage, mailbox, db }) => {
  test.setTimeout(90_000);
  // A draft: its Bewertungen count in its own statistics but in no popularity score, so other specs' means stay put.
  const { id: recipeId } = await createMinimalDraft(authorPage, `Mitgliederprobe ${randomUUID().slice(0, 8)}`);
  const keptEmail = uniqueEmail('mitglied-bleibt');
  const goneEmail = uniqueEmail('mitglied-geloescht');
  await registerAndVerify(page, mailbox, keptEmail);
  await registerAndVerify(emptyPage, mailbox, goneEmail);
  const keptId = await userIdOf(db, keptEmail);
  const goneId = await userIdOf(db, goneEmail);
  if (!keptId || !goneId) throw new Error('registration left no account');
  // No screen rates a draft.
  await db.insert(rating).values([
    { userId: keptId, recipeId, stars: 5 },
    { userId: goneId, recipeId, stars: 1 },
  ]);

  await searchMembers(authorPage, goneEmail);
  const row = authorPage.getByRole('row').filter({ hasText: goneEmail });
  await expect(row.getByRole('cell')).toContainText([goneEmail, /\d/, 'ja', '1']);
  await row.getByRole('button', { name: 'Löschen' }).click();
  await authorPage.getByRole('alertdialog').getByRole('button', { name: 'Löschen' }).click();
  await expect(authorPage.getByRole('alertdialog')).toBeHidden();
  await expect(row).toHaveCount(0);

  expect(await userIdOf(db, goneEmail)).toBeUndefined();
  expect(await db.select({ count: recipe.ratingCount, avg: recipe.ratingAvg }).from(recipe).where(eq(recipe.id, recipeId))).toEqual([
    { count: 1, avg: 5 },
  ]);
});

test('the list shows an unconfirmed member as not confirmed, and the author herself without role or delete buttons', async ({
  authorPage,
  page,
  stack,
}) => {
  const email = uniqueEmail('mitglied-unbestaetigt');
  await register(page, email);

  await searchMembers(authorPage, email);
  await expect(authorPage.getByRole('row').filter({ hasText: email }).getByRole('cell')).toContainText([
    email,
    'Mitglied',
    /\d/,
    'nein',
    '0',
  ]);

  await searchMembers(authorPage, stack.E2E_AUTHOR_EMAIL);
  const own = authorPage.getByRole('row').filter({ hasText: stack.E2E_AUTHOR_EMAIL });
  await expect(own.getByRole('cell')).toContainText([stack.E2E_AUTHOR_EMAIL, 'Autorin']);
  await expect(own.getByRole('button')).toHaveCount(0);
});

test('an invited person sets a password through the mail and signs in', async ({ authorPage, emptyPage, browser, mailbox }) => {
  const email = uniqueEmail('eingeladen');
  await authorPage.goto('/verwaltung/mitglieder');
  await authorPage.getByLabel('Mitglied einladen').fill(email);
  await authorPage.getByRole('button', { name: 'Einladen' }).click();
  await expect(authorPage.getByText(`Die Einladung an ${email} ist verschickt.`)).toBeVisible();

  await searchMembers(authorPage, email);
  await expect(authorPage.getByRole('row').filter({ hasText: email }).getByRole('cell')).toContainText([email, 'Mitglied', /\d/, 'nein']);
  await expect(authorPage.getByRole('row').filter({ hasText: email }).getByRole('button', { name: 'Zur Autorin machen' })).toHaveCount(0);
  expect((await mailbox.latestTo(email)).Subject).toBe('Du bist zu JulsKitchen eingeladen');

  await followMailLink(emptyPage, mailbox, email);
  await emptyPage.getByLabel('Neues Passwort').fill('eingeladen-und-da');
  await emptyPage.getByRole('button', { name: 'Passwort speichern' }).click();
  await expect(emptyPage.getByRole('heading', { name: 'Dein Passwort ist geändert' })).toBeVisible();

  const fresh = await browser.newPage();
  await signIn(fresh, email, 'eingeladen-und-da');
  await fresh.close();
});

test('inviting an address that already has an account is refused', async ({ authorPage, page, mailbox }) => {
  const email = uniqueEmail('schon-da');
  await registerAndVerify(page, mailbox, email);

  await authorPage.goto('/verwaltung/mitglieder');
  await authorPage.getByLabel('Mitglied einladen').fill(email);
  await authorPage.getByRole('button', { name: 'Einladen' }).click();
  await expect(authorPage.getByText('Für diese Adresse gibt es schon ein Konto.')).toBeVisible();
});

test('the author makes a member an author and back', async ({ authorPage, page, mailbox }) => {
  const email = uniqueEmail('wird-autorin');
  await registerAndVerify(page, mailbox, email);

  await searchMembers(authorPage, email);
  const row = authorPage.getByRole('row').filter({ hasText: email });
  await row.getByRole('button', { name: 'Zur Autorin machen' }).click();
  await expect(row.getByRole('cell')).toContainText([email, 'Autorin']);
  await expect(row.getByRole('button', { name: 'Löschen' })).toHaveCount(0);
  await page.goto('/verwaltung/mitglieder');
  await expect(page.getByRole('heading', { name: 'Mitglieder' })).toBeVisible();

  await row.getByRole('button', { name: 'Zum Mitglied machen' }).click();
  await expect(row.getByRole('cell')).toContainText([email, 'Mitglied']);
  await page.goto('/verwaltung/mitglieder');
  await expect(page).toHaveURL(/kein-zutritt/);
});
