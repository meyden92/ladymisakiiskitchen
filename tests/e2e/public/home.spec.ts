import { expect } from '@playwright/test';
import { test } from '../fixtures/test';

/** `--color-bg` (#18161B) as the browser reports a computed colour. */
const COLOR_BG = 'rgb(24, 22, 27)';

test('the home page shows the JulsKitchen branding in German on the dark background', async ({ page }) => {
  await page.goto('/');

  await expect(page.locator('html')).toHaveAttribute('lang', 'de');
  await expect(page.getByRole('banner').getByRole('img', { name: 'JulsKitchen' })).toBeVisible();
  await expect(page.locator('body')).toHaveCSS('background-color', COLOR_BG);
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
});

test('the home page loads nothing from another domain than its own and the media domain', async ({ page, baseURL, stack }) => {
  const allowed = [baseURL, new URL(stack.E2E_CDN_URL).origin];
  const foreign: string[] = [];
  page.on('request', (request) => {
    if (!allowed.includes(new URL(request.url()).origin)) foreign.push(request.url());
  });

  await page.goto('/');
  await page.waitForLoadState('networkidle');

  expect(foreign).toEqual([]);
});

test('the default share image is an absolute URL that loads', async ({ page, request }) => {
  await page.goto('/');
  const ogImage = (await page.locator('meta[property="og:image"]').getAttribute('content')) ?? '';
  expect(ogImage).toMatch(/^https?:\/\/[^/]+\/og-default\.png$/);
  expect((await request.get(ogImage)).status()).toBe(200);
});

test('on a phone the navigation opens as a menu', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await page.goto('/');

  const banner = page.getByRole('banner');
  await expect(banner.getByRole('link', { name: 'Rezepte' })).toBeHidden();
  await banner.getByRole('button', { name: 'Menü' }).click();
  await expect(page.getByRole('dialog').getByRole('link', { name: 'Rezepte' })).toBeVisible();
});

test('on a phone a visitor finds sign-in in the menu and the page does not scroll sideways', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await page.goto('/');

  expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
  await page.getByRole('banner').getByRole('button', { name: 'Menü' }).click();
  const menu = page.getByRole('dialog');
  await expect(menu.getByRole('link', { name: 'Anmelden' })).toBeVisible();
  await expect(menu.getByRole('link', { name: 'Registrieren' })).toBeVisible();
});

test('the footer links to the legal pages', async ({ page }) => {
  await page.goto('/');

  const footer = page.getByRole('contentinfo');
  for (const name of ['Über mich', 'Impressum', 'Datenschutz']) {
    await expect(footer.getByRole('link', { name })).toBeVisible();
  }
});

test('an unknown route answers 404 with a German page', async ({ page }) => {
  const response = await page.goto('/gibt-es-nicht');

  expect(response?.status()).toBe(404);
  await expect(page.getByRole('heading', { level: 1, name: 'Seite nicht gefunden' })).toBeVisible();
});

test('/api/health reports ok with the build', async ({ request }) => {
  const response = await request.get('/api/health');

  expect(response.status()).toBe(200);
  const body = await response.json();
  expect(body).toMatchObject({ status: 'ok', build: { commit: expect.any(String), time: expect.any(String) } });
  expect(Number.isNaN(Date.parse(body.timestamp))).toBe(false);
});
