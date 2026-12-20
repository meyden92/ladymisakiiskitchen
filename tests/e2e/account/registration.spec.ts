import { expect } from '@playwright/test';
import { eq } from 'drizzle-orm';
import { user } from '../../../src/db/schema';
import {
  followMailLink,
  MAIL_FAILED,
  register,
  registerAndVerify,
  TEST_PASSWORD,
  undeliverableEmail,
  uniqueEmail,
  uniqueUsername,
} from '../fixtures/accounts';
import { test } from '../fixtures/test';

test('a visitor registers, confirms the mail and is signed in', async ({ page, mailbox }) => {
  const email = uniqueEmail('registrierung');
  await register(page, email);

  const mail = await mailbox.latestTo(email);
  expect(mail.Subject).toBe('Bestätige deine E-Mail-Adresse');
  expect(mail.Text).toContain('Hallo!');

  await page.goto(mailbox.extractLink(mail));
  await expect(page.getByRole('heading', { name: 'Deine E-Mail-Adresse ist bestätigt' })).toBeVisible();
  await page.getByRole('button', { name: 'Konto-Menü' }).click();
  await expect(page.getByRole('menuitem', { name: 'Mein Konto' })).toBeVisible();
  await expect(page.getByRole('menuitem', { name: 'Abmelden' })).toBeVisible();
  await expect(page.getByRole('menuitem', { name: 'Verwaltung' })).toHaveCount(0);
});

test('the address is stored in lower case', async ({ page, db }) => {
  const email = uniqueEmail('grossschreibung');
  await register(page, email.toUpperCase());

  const rows = await db.select({ email: user.email }).from(user).where(eq(user.email, email));
  expect(rows).toEqual([{ email }]);
});

test('a password shorter than 10 characters is refused', async ({ page }) => {
  await page.goto('/registrieren');
  await page.getByLabel('E-Mail-Adresse').fill(uniqueEmail('kurz'));
  await page.getByLabel('Passwort', { exact: true }).fill('zu-kurz');
  await page.getByRole('button', { name: 'Konto anlegen' }).click();

  await expect(page.getByText('Dein Passwort braucht mindestens 10 Zeichen.')).toBeVisible();
});

test('signing in before confirming shows a hint, and "Mail erneut senden" sends a new mail', async ({ page, mailbox }) => {
  const email = uniqueEmail('unbestaetigt');
  await register(page, email);
  const first = await mailbox.latestTo(email);

  await page.goto('/anmelden');
  await page.getByLabel('E-Mail-Adresse').fill(email);
  await page.getByLabel('Passwort', { exact: true }).fill(TEST_PASSWORD);
  await page.getByRole('button', { name: 'Anmelden', exact: true }).click();
  await expect(page.getByText('Bitte bestätige zuerst deine E-Mail-Adresse.')).toBeVisible();

  await page.getByRole('button', { name: 'Mail erneut senden' }).click();
  await expect(page.getByText('Wir haben dir eine neue Mail geschickt.')).toBeVisible();
  await expect.poll(async () => (await mailbox.latestTo(email)).ID).not.toBe(first.ID);
});

test('"Mail erneut senden" on the inbox page sends a new mail', async ({ page, mailbox }) => {
  const email = uniqueEmail('erneut');
  await register(page, email);
  const first = await mailbox.latestTo(email);

  await page.getByRole('button', { name: 'Mail erneut senden' }).click();
  await expect(page.getByText('Wir haben dir eine neue Mail geschickt.')).toBeVisible();
  await expect.poll(async () => (await mailbox.latestTo(email)).ID).not.toBe(first.ID);
});

test('a confirmation link used a second time explains itself instead of failing', async ({ page, emptyPage, mailbox }) => {
  const email = uniqueEmail('doppelt');
  await registerAndVerify(page, mailbox, email);

  await followMailLink(emptyPage, mailbox, email);
  await expect(emptyPage.getByRole('heading', { name: 'Dieser Link wurde schon benutzt' })).toBeVisible();
  await expect(emptyPage.getByRole('link', { name: 'Zur Anmeldung' })).toBeVisible();
});

test('an invalid confirmation link offers a new mail', async ({ page, mailbox }) => {
  const email = uniqueEmail('ungueltig');
  await register(page, email);
  const link = new URL(mailbox.extractLink(await mailbox.latestTo(email)));
  link.searchParams.set('token', 'kaputt');

  await page.goto(link.toString());
  await expect(page.getByRole('heading', { name: 'Dieser Link ist abgelaufen oder ungültig' })).toBeVisible();
  await page.getByLabel('E-Mail-Adresse').fill(email);
  await page.getByRole('button', { name: 'Neue Mail anfordern' }).click();
  await expect(page.getByText('Wir haben dir eine neue Mail geschickt.')).toBeVisible();
});

test('registering an address that already has an account looks the same and sends no mail', async ({ page, emptyPage, mailbox }) => {
  const email = uniqueEmail('vergeben');
  await register(page, email);
  const first = await mailbox.latestTo(email);

  await register(emptyPage, email);
  // The app sends before it answers, so a second mail would already be there.
  expect((await mailbox.latestTo(email)).ID).toBe(first.ID);
});

test('a filled honeypot field reports success but creates no account', async ({ page, db }) => {
  const email = uniqueEmail('koeder');
  await page.goto('/registrieren');
  await page.getByLabel('E-Mail-Adresse').fill(email);
  await page.getByLabel('Benutzername').fill(uniqueUsername('koeder'));
  await page.getByLabel('Passwort', { exact: true }).fill(TEST_PASSWORD);
  await page.locator('input[name="website"]').fill('https://spam.example', { force: true });
  await page.getByRole('button', { name: 'Konto anlegen' }).click();

  await expect(page.getByRole('heading', { name: 'Schau in dein Postfach' })).toBeVisible();
  expect(await db.select().from(user).where(eq(user.email, email))).toEqual([]);
});

test('the fourth registration within an hour from one address names the waiting time', async ({ page }) => {
  for (let attempt = 1; attempt <= 3; attempt++) await register(page, uniqueEmail('viele'));

  await page.goto('/registrieren');
  await page.getByLabel('E-Mail-Adresse').fill(uniqueEmail('viele'));
  await page.getByLabel('Benutzername').fill(uniqueUsername('viele'));
  await page.getByLabel('Passwort', { exact: true }).fill(TEST_PASSWORD);
  await page.getByRole('button', { name: 'Konto anlegen' }).click();
  await expect(page.getByRole('alert')).toHaveText(/Zu viele Versuche\. Bitte warte 60 Minuten/);
});

test('a confirmation mail that cannot be sent is reported, with a way to send it again', async ({ page }) => {
  const email = undeliverableEmail('registrierung');
  await page.goto('/registrieren');
  await page.getByLabel('E-Mail-Adresse').fill(email);
  await page.getByLabel('Benutzername').fill(uniqueUsername('registrierung'));
  await page.getByLabel('Passwort', { exact: true }).fill(TEST_PASSWORD);
  await page.getByRole('button', { name: 'Konto anlegen' }).click();
  await expect(page.getByText(MAIL_FAILED)).toBeVisible();

  // The retry goes through "send again": registering a second time would find the address taken and send nothing.
  await page.getByRole('button', { name: 'Mail erneut senden' }).click();
  await expect(page.getByText(MAIL_FAILED)).toHaveCount(2);
});
