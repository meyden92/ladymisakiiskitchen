import { expect, type Page } from '@playwright/test';
import {
  followMailLink,
  MAIL_FAILED,
  registerAndVerify,
  signIn,
  TEST_PASSWORD,
  undeliverableEmail,
  uniqueEmail,
  uniqueUsername,
} from '../fixtures/accounts';
import { test } from '../fixtures/test';

async function requestReset(page: Page, email: string): Promise<string> {
  await page.goto('/passwort-vergessen');
  await page.getByLabel('E-Mail-Adresse').fill(email);
  await page.getByRole('button', { name: 'Link anfordern' }).click();
  const notice = page.getByRole('alert');
  await expect(notice).toBeVisible();
  return (await notice.textContent()) ?? '';
}

test('"Passwort vergessen" answers the same for a known and an unknown address', async ({ page, emptyPage, mailbox }) => {
  const known = uniqueEmail('vergessen-bekannt');
  await registerAndVerify(page, mailbox, known);

  const forUnknown = await requestReset(emptyPage, uniqueEmail('vergessen-unbekannt'));
  const forKnown = await requestReset(emptyPage, known);

  expect(forKnown).toBe(forUnknown);
  expect((await mailbox.latestTo(known)).Subject).toBe('Setz dein Passwort zurück');
});

test('the reset link sets a new password, and signing in with it works', async ({ page, emptyPage, browser, mailbox }) => {
  const email = uniqueEmail('zuruecksetzen');
  await registerAndVerify(page, mailbox, email);
  await requestReset(emptyPage, email);

  await followMailLink(emptyPage, mailbox, email);
  await emptyPage.getByLabel('Neues Passwort').fill('ganz-neues-passwort');
  await emptyPage.getByRole('button', { name: 'Passwort speichern' }).click();
  await expect(emptyPage.getByRole('heading', { name: 'Dein Passwort ist geändert' })).toBeVisible();

  const fresh = await browser.newPage();
  await signIn(fresh, email, 'ganz-neues-passwort');
  await fresh.close();
});

test('a reset link used a second time offers a new one', async ({ page, emptyPage, mailbox }) => {
  const email = uniqueEmail('zuruecksetzen-doppelt');
  await registerAndVerify(page, mailbox, email);
  await requestReset(emptyPage, email);
  const link = mailbox.extractLink(await mailbox.latestTo(email));

  await emptyPage.goto(link);
  await emptyPage.getByLabel('Neues Passwort').fill('ganz-neues-passwort');
  await emptyPage.getByRole('button', { name: 'Passwort speichern' }).click();
  await expect(emptyPage.getByRole('heading', { name: 'Dein Passwort ist geändert' })).toBeVisible();

  await emptyPage.goto(link);
  await expect(emptyPage.getByRole('heading', { name: 'Dieser Link ist abgelaufen oder ungültig' })).toBeVisible();
  await expect(emptyPage.getByRole('link', { name: 'Neuen Link anfordern' })).toBeVisible();
});

test('a member changes the password on /konto', async ({ page, browser, mailbox }) => {
  const email = uniqueEmail('aendern');
  await registerAndVerify(page, mailbox, email);

  await page.goto('/konto');
  await page.getByLabel('Aktuelles Passwort').fill(TEST_PASSWORD);
  await page.getByLabel('Neues Passwort').fill('noch-ein-passwort');
  await page.getByRole('button', { name: 'Passwort ändern' }).click();
  await expect(page.getByText('Dein Passwort ist geändert.')).toBeVisible();

  const fresh = await browser.newPage();
  await signIn(fresh, email, 'noch-ein-passwort');
  await fresh.close();
});

test('a password reset signs the account out on every other device', async ({ page, emptyPage, mailbox }) => {
  const email = uniqueEmail('zuruecksetzen-abmelden');
  await registerAndVerify(page, mailbox, email);
  await requestReset(emptyPage, email);
  await followMailLink(emptyPage, mailbox, email);
  await emptyPage.getByLabel('Neues Passwort').fill('ganz-neues-passwort');
  await emptyPage.getByRole('button', { name: 'Passwort speichern' }).click();
  await expect(emptyPage.getByRole('heading', { name: 'Dein Passwort ist geändert' })).toBeVisible();

  await page.goto('/');
  await expect(page.getByRole('banner').getByRole('link', { name: 'Anmelden' })).toBeVisible();
});

test('changing the password signs the account out on every other device, not on this one', async ({ page, browser, mailbox }) => {
  const email = uniqueEmail('aendern-abmelden');
  await registerAndVerify(page, mailbox, email);
  const otherDevice = await browser.newPage();
  await signIn(otherDevice, email, TEST_PASSWORD);

  await page.goto('/konto');
  await page.getByLabel('Aktuelles Passwort').fill(TEST_PASSWORD);
  await page.getByLabel('Neues Passwort').fill('noch-ein-passwort');
  await page.getByRole('button', { name: 'Passwort ändern' }).click();
  await expect(page.getByText('Dein Passwort ist geändert.')).toBeVisible();

  await otherDevice.goto('/');
  await expect(otherDevice.getByRole('banner').getByRole('link', { name: 'Anmelden' })).toBeVisible();
  await otherDevice.close();
  await page.goto('/konto');
  await expect(page.getByRole('heading', { name: 'Mein Konto' })).toBeVisible();
});

test('a wrong current password changes nothing', async ({ page, mailbox }) => {
  await registerAndVerify(page, mailbox, uniqueEmail('aendern-falsch'));

  await page.goto('/konto');
  await page.getByLabel('Aktuelles Passwort').fill('stimmt-leider-nicht');
  await page.getByLabel('Neues Passwort').fill('noch-ein-passwort');
  await page.getByRole('button', { name: 'Passwort ändern' }).click();
  await expect(page.getByText('Dein aktuelles Passwort stimmt nicht.')).toBeVisible();
});

test('a reset mail that cannot be sent is reported', async ({ page }) => {
  const email = undeliverableEmail('vergessen');
  // The account exists even though its confirmation mail could not be sent.
  await page.goto('/registrieren');
  await page.getByLabel('E-Mail-Adresse').fill(email);
  await page.getByLabel('Benutzername').fill(uniqueUsername('vergessen'));
  await page.getByLabel('Passwort', { exact: true }).fill(TEST_PASSWORD);
  await page.getByRole('button', { name: 'Konto anlegen' }).click();
  await expect(page.getByText(MAIL_FAILED)).toBeVisible();

  expect(await requestReset(page, email)).toBe(MAIL_FAILED);
});
