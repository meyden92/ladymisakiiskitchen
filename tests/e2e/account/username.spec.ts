import { expect } from '@playwright/test';
import { eq } from 'drizzle-orm';
import { user } from '../../../src/db/schema';
import { followMailLink, register, TEST_PASSWORD, uniqueEmail, uniqueUsername } from '../fixtures/accounts';
import { test } from '../fixtures/test';

test('the Benutzername chosen at registration names the account', async ({ page, mailbox }) => {
  const email = uniqueEmail('benutzername');
  const username = uniqueUsername('Köchin');
  await register(page, email, TEST_PASSWORD, username);
  await followMailLink(page, mailbox, email);

  await page.goto('/konto');
  await expect(page.getByText(`Angemeldet als ${username}`)).toBeVisible();
  await expect(page.getByRole('textbox', { name: 'Benutzername' })).toHaveCount(0);
});

test('a Benutzername in use, in any case, is refused at registration', async ({ page, emptyPage }) => {
  const username = uniqueUsername('vergeben');
  await register(page, uniqueEmail('erste'), TEST_PASSWORD, username);

  await emptyPage.goto('/registrieren');
  await emptyPage.getByLabel('E-Mail-Adresse').fill(uniqueEmail('zweite'));
  await emptyPage.getByLabel('Benutzername').fill(username.toUpperCase());
  await emptyPage.getByLabel('Passwort', { exact: true }).fill(TEST_PASSWORD);
  await emptyPage.getByRole('button', { name: 'Konto anlegen' }).click();
  await expect(emptyPage.getByText('Dieser Benutzername ist schon vergeben.')).toBeVisible();
});

test('a Benutzername with a space is refused', async ({ page }) => {
  await page.goto('/registrieren');
  await page.getByLabel('E-Mail-Adresse').fill(uniqueEmail('leerzeichen'));
  await page.getByLabel('Benutzername').fill('mit leerzeichen');
  await page.getByLabel('Passwort', { exact: true }).fill(TEST_PASSWORD);
  await page.getByRole('button', { name: 'Konto anlegen' }).click();
  await expect(page.getByText('Erlaubt sind Buchstaben, Ziffern, Punkt, Unterstrich und Bindestrich.')).toBeVisible();
});

test('an account without a Benutzername chooses one before going on, once', async ({ page, mailbox, db }) => {
  const email = uniqueEmail('ohne-name');
  await register(page, email);
  await followMailLink(page, mailbox, email);
  // As an account from before Benutzernamen, or an accepted Einladung.
  await db.update(user).set({ username: null }).where(eq(user.email, email));

  // Confirming signed the account in; the next full load reads it without a Benutzername.
  await page.goto('/merkliste');
  await expect(page).toHaveURL(/\/benutzername\?redirect=/);

  const username = uniqueUsername('nachgeholt');
  await page.getByLabel('Benutzername').fill(username);
  await page.getByRole('button', { name: 'Benutzernamen speichern' }).click();
  await expect(page).toHaveURL('/merkliste');

  await page.goto('/benutzername');
  await expect(page).toHaveURL('/');
  expect(await db.select({ username: user.username }).from(user).where(eq(user.email, email))).toEqual([{ username }]);
});
