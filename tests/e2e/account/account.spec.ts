import { spawnSync } from 'node:child_process';
import { expect } from '@playwright/test';
import { eq } from 'drizzle-orm';
import { user } from '../../../src/db/schema';
import { register, registerAndVerify, signIn, TEST_PASSWORD, uniqueEmail } from '../fixtures/accounts';
import { test } from '../fixtures/test';

test('deleting the account signs it out on every device and removes it', async ({ page, browser, mailbox, db }) => {
  const email = uniqueEmail('loeschen');
  await registerAndVerify(page, mailbox, email);
  const otherDevice = await browser.newPage();
  await signIn(otherDevice, email, TEST_PASSWORD);

  await page.goto('/konto');
  await page.getByRole('button', { name: 'Konto löschen' }).click();
  const dialog = page.getByRole('alertdialog');
  await dialog.getByLabel('Passwort').fill(TEST_PASSWORD);
  await dialog.getByRole('button', { name: 'Endgültig löschen' }).click();
  await expect(page.getByRole('link', { name: 'Anmelden' })).toBeVisible();

  await otherDevice.reload();
  await expect(otherDevice.getByRole('link', { name: 'Anmelden' })).toBeVisible();
  await otherDevice.close();
  expect(await db.select().from(user).where(eq(user.email, email))).toEqual([]);
});

test('deleting the account needs the right password', async ({ page, mailbox, db }) => {
  const email = uniqueEmail('loeschen-falsch');
  await registerAndVerify(page, mailbox, email);

  await page.goto('/konto');
  await page.getByRole('button', { name: 'Konto löschen' }).click();
  const dialog = page.getByRole('alertdialog');
  await dialog.getByLabel('Passwort').fill('stimmt-leider-nicht');
  await dialog.getByRole('button', { name: 'Endgültig löschen' }).click();

  await expect(dialog.getByText('Das Passwort stimmt nicht.')).toBeVisible();
  expect(await db.select({ email: user.email }).from(user).where(eq(user.email, email))).toEqual([{ email }]);
});

test('the sixth password attempt to delete the account within 15 minutes is refused with the waiting time', async ({
  page,
  mailbox,
  db,
}) => {
  const email = uniqueEmail('loeschen-gesperrt');
  await registerAndVerify(page, mailbox, email);

  await page.goto('/konto');
  await page.getByRole('button', { name: 'Konto löschen' }).click();
  const dialog = page.getByRole('alertdialog');
  for (let attempt = 1; attempt <= 6; attempt++) {
    await dialog.getByLabel('Passwort').fill(`falsch-${attempt}-passwort`);
    await dialog.getByRole('button', { name: 'Endgültig löschen' }).click();
    const expected = attempt <= 5 ? 'Das Passwort stimmt nicht.' : /Zu viele Versuche\. Bitte warte 15 Minuten/;
    await expect(dialog.getByText(expected)).toBeVisible();
  }
  expect(await db.select({ email: user.email }).from(user).where(eq(user.email, email))).toEqual([{ email }]);
});

test('signing out from the account menu ends the session', async ({ page, mailbox }) => {
  await registerAndVerify(page, mailbox, uniqueEmail('abmelden'));
  await page.goto('/');
  await page.getByRole('button', { name: 'Konto-Menü' }).click();
  await page.getByRole('menuitem', { name: 'Abmelden' }).click();

  await expect(page.getByRole('link', { name: 'Anmelden' })).toBeVisible();
});

test('a signed-in browser holds exactly one cookie, the session cookie', async ({ page, mailbox }) => {
  const email = uniqueEmail('ein-cookie');
  await registerAndVerify(page, mailbox, email);
  await page.context().clearCookies();
  await signIn(page, email, TEST_PASSWORD);
  await page.goto('/konto');
  await expect(page.getByRole('heading', { name: 'Mein Konto' })).toBeVisible();

  const names = (await page.context().cookies()).map((cookie) => cookie.name);
  expect(names).toEqual([expect.stringMatching(/session_token$/)]);
});

test('a visitor on /konto is sent to sign in and comes back afterwards', async ({ page, mailbox }) => {
  const email = uniqueEmail('zurueck');
  await registerAndVerify(page, mailbox, email);
  await page.context().clearCookies();

  await page.goto('/konto');
  await expect(page).toHaveURL('/anmelden?redirect=%2Fkonto');
  await page.getByLabel('E-Mail-Adresse').fill(email);
  await page.getByLabel('Passwort', { exact: true }).fill(TEST_PASSWORD);
  await page.getByRole('button', { name: 'Anmelden', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Mein Konto' })).toBeVisible();
});

test('a member on /verwaltung is sent to the 403 page', async ({ memberPage }) => {
  await memberPage.goto('/verwaltung');
  await expect(memberPage).toHaveURL('/kein-zutritt');
  await expect(memberPage.getByRole('heading', { name: 'Kein Zutritt' })).toBeVisible();
});

test('the author reaches /verwaltung through her account menu', async ({ authorPage }) => {
  await authorPage.goto('/');
  await authorPage.getByRole('button', { name: 'Konto-Menü' }).click();
  await authorPage.getByRole('menuitem', { name: 'Verwaltung' }).click();

  await expect(authorPage.getByRole('heading', { level: 1, name: 'Rezepte' })).toBeVisible();
  await expect(authorPage.getByRole('heading', { name: 'Kein Zutritt' })).toHaveCount(0);
});

test('a member server function answers 401 once the session is gone', async ({ page, mailbox, playwright, baseURL }) => {
  await registerAndVerify(page, mailbox, uniqueEmail('ohne-sitzung'));
  await page.goto('/konto');
  await page.getByRole('button', { name: 'Konto löschen' }).click();
  const dialog = page.getByRole('alertdialog');
  await dialog.getByLabel('Passwort').fill('stimmt-leider-nicht');
  const [call] = await Promise.all([
    page.waitForRequest((request) => request.url().includes('/_serverFn/')),
    dialog.getByRole('button', { name: 'Endgültig löschen' }).click(),
  ]);

  // The same call, replayed without the session cookie.
  const { cookie: _cookie, ...headers } = await call.allHeaders();
  const visitor = await playwright.request.newContext({ baseURL });
  const response = await visitor.fetch(call.url(), { method: call.method(), headers, data: call.postDataBuffer() ?? undefined });
  expect(response.status()).toBe(401);
  expect(await response.text()).toContain('Bitte melde dich an.');
  await visitor.dispose();
});

test('the sixth sign-in within 15 minutes from one address is refused with the waiting time', async ({ page }) => {
  await page.goto('/anmelden');
  const email = uniqueEmail('gesperrt');
  for (let attempt = 1; attempt <= 6; attempt++) {
    await page.getByLabel('E-Mail-Adresse').fill(email);
    await page.getByLabel('Passwort', { exact: true }).fill(`falsch-${attempt}-passwort`);
    await page.getByRole('button', { name: 'Anmelden', exact: true }).click();
    const expected = attempt <= 5 ? 'E-Mail-Adresse oder Passwort stimmen nicht.' : /Zu viele Versuche\. Bitte warte 15 Minuten/;
    await expect(page.getByRole('alert')).toHaveText(expected);
  }
});

test.describe('auth:create-author', () => {
  function createAuthor(stack: { E2E_APP_CONTAINER: string }, email: string, stdin = '') {
    return spawnSync('docker', ['exec', '-i', stack.E2E_APP_CONTAINER, 'bun', 'run', 'auth:create-author', email], {
      input: stdin,
      encoding: 'utf8',
    });
  }

  test('refuses a second author and leaves the account a member', async ({ page, stack, db, mailbox }) => {
    const email = uniqueEmail('zweite-autorin');
    await registerAndVerify(page, mailbox, email);

    const result = createAuthor(stack, email);

    expect(result.status).toBe(1);
    expect(result.stderr).toContain(`${stack.E2E_AUTHOR_EMAIL} ist schon die Autorin.`);
    expect(await db.select({ role: user.role }).from(user).where(eq(user.email, email))).toEqual([{ role: 'member' }]);
  });

  test('refuses to promote an unconfirmed account', async ({ page, stack, db }) => {
    const email = uniqueEmail('unbestaetigte-autorin');
    await register(page, email);

    const result = createAuthor(stack, email);

    expect(result.status).toBe(1);
    expect(result.stderr).toContain(`Das Konto ${email} ist noch nicht bestätigt.`);
    expect(await db.select({ role: user.role }).from(user).where(eq(user.email, email))).toEqual([{ role: 'member' }]);
  });

  test('run again for the author, it keeps her the author', async ({ stack, db }) => {
    const result = createAuthor(stack, stack.E2E_AUTHOR_EMAIL);

    expect(result.status).toBe(0);
    expect(await db.select({ role: user.role }).from(user).where(eq(user.role, 'author'))).toHaveLength(1);
  });
});
