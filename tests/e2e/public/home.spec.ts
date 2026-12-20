import { expect, type Locator, type Page } from '@playwright/test';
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

  await expect(page.getByRole('navigation', { name: 'Hauptnavigation' })).toBeHidden();
  await page.getByRole('banner').getByRole('button', { name: 'Menü' }).click();
  const menu = page.getByRole('dialog');
  await menu.getByRole('button', { name: 'Rezepte' }).click();
  await expect(menu.getByRole('link', { name: 'Alle Rezepte' })).toBeVisible();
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

/** A marker on `window` survives only a navigation inside the app, never a full page load. */
async function markDocument(page: Page): Promise<() => Promise<boolean>> {
  await page.evaluate(() => Object.assign(window, { sameDocument: true }));
  return () => page.evaluate(() => 'sameDocument' in window);
}

test('the navigation navigates inside the app, in the sidebar and in the phone menu', async ({ page }) => {
  await page.goto('/');
  const banner = page.getByRole('banner');
  // The header renders before hydration; its account slot shows the visitor links only once React runs.
  await expect(banner.getByRole('link', { name: 'Anmelden' })).toBeVisible();
  let stillSameDocument = await markDocument(page);
  const sidebar = page.getByRole('navigation', { name: 'Hauptnavigation' });
  await sidebar.getByRole('button', { name: 'Rezepte' }).click();
  await sidebar.getByRole('link', { name: 'Alle Rezepte' }).click();
  await expect(page).toHaveURL('/rezepte');
  expect(await stillSameDocument()).toBe(true);

  await page.setViewportSize({ width: 360, height: 740 });
  stillSameDocument = await markDocument(page);
  await banner.getByRole('button', { name: 'Menü' }).click();
  await page.getByRole('dialog').getByRole('link', { name: 'Registrieren' }).click();
  await expect(page).toHaveURL('/registrieren');
  expect(await stillSameDocument()).toBe(true);
});

test('„Rezepte“ in the sidebar folds out to the Kategorien, each opening the list filtered by it', async ({ page }) => {
  await page.goto('/');
  const sidebar = page.getByRole('navigation', { name: 'Hauptnavigation' });
  const recipes = sidebar.getByRole('button', { name: 'Rezepte' });
  await expect(recipes).toHaveAttribute('aria-expanded', 'false');
  await expect(sidebar.getByRole('link', { name: 'Hauptgericht' })).toBeHidden();

  await recipes.click();
  await sidebar.getByRole('link', { name: 'Hauptgericht' }).click();
  await expect(page).toHaveURL('/rezepte?kategorie=hauptgericht');
  await expect(sidebar.getByRole('link', { name: 'Hauptgericht' })).toHaveAttribute('aria-current', 'page');
  await expect(sidebar.getByRole('link', { name: 'Alle Rezepte' })).not.toHaveAttribute('aria-current', 'page');
});

test('the account menu items are links', async ({ memberPage }) => {
  await memberPage.goto('/');
  await memberPage.getByRole('button', { name: 'Konto-Menü' }).click();
  const item = memberPage.getByRole('menuitem', { name: 'Mein Konto' });
  await expect(item).toHaveAttribute('href', '/konto');
  await item.click();
  await expect(memberPage.getByRole('heading', { name: 'Mein Konto' })).toBeVisible();
});

test('the footer links to the legal pages', async ({ page }) => {
  await page.goto('/');

  const footer = page.getByRole('contentinfo');
  for (const name of ['Über mich', 'Impressum', 'Datenschutz']) {
    await expect(footer.getByRole('link', { name })).toBeVisible();
  }
});

const SOCIAL_ORIGINS = {
  Instagram: 'https://www.instagram.com',
  YouTube: 'https://www.youtube.com',
  Pinterest: 'https://www.pinterest.com',
};

async function expectSocialLinks(region: Locator) {
  for (const [name, origin] of Object.entries(SOCIAL_ORIGINS)) {
    const link = region.getByRole('link', { name });
    await expect(link).toBeVisible();
    expect(new URL((await link.getAttribute('href')) ?? '').origin).toBe(origin);
    await expect(link).toHaveAttribute('target', '_blank');
  }
}

test('the sidebar, the phone menu and the footer link to Instagram, YouTube and Pinterest', async ({ page }) => {
  await page.goto('/');
  await expectSocialLinks(page.getByRole('navigation', { name: 'Hauptnavigation' }));
  await expectSocialLinks(page.getByRole('contentinfo'));

  await page.setViewportSize({ width: 360, height: 740 });
  await page.getByRole('banner').getByRole('button', { name: 'Menü' }).click();
  await expectSocialLinks(page.getByRole('dialog'));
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
