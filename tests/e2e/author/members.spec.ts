import { randomUUID } from 'node:crypto';
import { expect, type Page } from '@playwright/test';
import { eq } from 'drizzle-orm';
import { rating, recipe, user } from '../../../src/db/schema';
import { register, registerAndVerify, uniqueEmail } from '../fixtures/accounts';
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

test('the list shows an unconfirmed member as not confirmed and never the author', async ({ authorPage, page, stack }) => {
  const email = uniqueEmail('mitglied-unbestaetigt');
  await register(page, email);

  await searchMembers(authorPage, email);
  await expect(authorPage.getByRole('row').filter({ hasText: email }).getByRole('cell')).toContainText([email, /\d/, 'nein', '0']);

  await searchMembers(authorPage, stack.E2E_AUTHOR_EMAIL);
  await expect(authorPage.getByText(`Kein Mitglied passt zu „${stack.E2E_AUTHOR_EMAIL}“.`)).toBeVisible();
});
