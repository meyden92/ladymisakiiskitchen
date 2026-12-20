import { randomUUID } from 'node:crypto';
import { expect, type Page } from '@playwright/test';
import type { Mailbox } from './mailbox';

/** Every account a spec registers uses this password unless the spec is about passwords. */
export const TEST_PASSWORD = 'kochen-macht-froh';

/** An address no other test uses; `prefix` names the spec in the stack's data. */
export function uniqueEmail(prefix: string): string {
  return `${prefix}-${randomUUID().slice(0, 8)}@julskitchen.test`;
}

/**
 * An address the stack's Mailpit refuses (`MP_SMTP_ALLOWED_RECIPIENTS` takes
 * only `@julskitchen.test`), so every mail to it fails as in an SMTP outage.
 */
export function undeliverableEmail(prefix: string): string {
  return `${prefix}-${randomUUID().slice(0, 8)}@unzustellbar.test`;
}

/** A Benutzername no other test uses; `prefix` (at most 15 characters) names the spec. */
export function uniqueUsername(prefix: string): string {
  return `${prefix}-${randomUUID().slice(0, 8)}`;
}

/** The Mailer's message when a mail cannot be sent. */
export const MAIL_FAILED = 'Die E-Mail konnte gerade nicht verschickt werden. Versuch es gleich noch einmal.';

/** Fills and sends the registration form; resolves once the "check your inbox" page shows. */
export async function register(page: Page, email: string, password = TEST_PASSWORD, username = uniqueUsername('konto')): Promise<void> {
  await page.goto('/registrieren');
  await page.getByLabel('E-Mail-Adresse').fill(email);
  await page.getByLabel('Benutzername').fill(username);
  await page.getByLabel('Passwort', { exact: true }).fill(password);
  await page.getByRole('button', { name: 'Konto anlegen' }).click();
  await expect(page.getByRole('heading', { name: 'Schau in dein Postfach' })).toBeVisible();
}

/** Opens the newest mail to `email` and follows its link in `page`. */
export async function followMailLink(page: Page, mailbox: Mailbox, email: string): Promise<void> {
  await page.goto(mailbox.extractLink(await mailbox.latestTo(email)));
}

/** Registers through the real form and confirms through the link in Mailpit; `page` ends up signed in. */
export async function registerAndVerify(page: Page, mailbox: Mailbox, email: string, password = TEST_PASSWORD): Promise<void> {
  await register(page, email, password);
  await followMailLink(page, mailbox, email);
  await expect(page.getByRole('button', { name: 'Konto-Menü' })).toBeVisible();
}

/** Signs in through `/anmelden`; resolves once the header shows the account menu. */
export async function signIn(page: Page, email: string, password: string): Promise<void> {
  await page.goto('/anmelden');
  await page.getByLabel('E-Mail-Adresse').fill(email);
  await page.getByLabel('Passwort', { exact: true }).fill(password);
  await page.getByRole('button', { name: 'Anmelden', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Konto-Menü' })).toBeVisible();
}
