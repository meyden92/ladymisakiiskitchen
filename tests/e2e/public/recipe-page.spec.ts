import { randomUUID } from 'node:crypto';
import { expect, type Page } from '@playwright/test';
import { addLine, addStep, PHOTO, saveDraft, startRecipe, upload } from '../fixtures/recipes';
import { test } from '../fixtures/test';

/**
 * One published recipe for 4 servings with a catalogue ingredient by weight
 * and one by spoon, an ingredient without nutrition values and one "nach
 * Geschmack"; plus a draft whose only ingredient has no values. Built once
 * through the editor; the tests run in order in one worker and only read.
 */
test.describe.configure({ mode: 'default', timeout: 60_000 });

const suffix = randomUUID().slice(0, 8);
const title = `Ofengemüse ${suffix}`;
const noValues = `Zitronenabrieb ${suffix}`;
const tagName = `blech-${suffix}`;
const draftTitle = `Kräuterquark ${suffix}`;
let slug = '';
let draftSlug = '';

test.beforeAll(async ({ browser, authorState }) => {
  test.setTimeout(180_000);
  const context = await browser.newContext({ storageState: authorState });
  const page = await context.newPage();

  await startRecipe(page, title);
  await upload(page, page.getByLabel('Titelfoto'), PHOTO);
  await page.getByLabel('Tag hinzufügen').fill(tagName);
  await page.getByLabel('Tag hinzufügen').press('Enter');
  await addLine(page, { ingredient: 'Weizenmehl', amount: '200', unit: 'g' });
  await addLine(page, { ingredient: 'Olivenöl', amount: '1', unit: 'EL' });
  await addLine(page, { ingredient: noValues, amount: '1', unit: 'TL', createIn: 'Obst & Gemüse' });
  await addLine(page, { ingredient: 'Salz' });
  await addStep(page, 'Das Gemüse waschen und in grobe Stücke schneiden.');
  await addStep(page, 'Alles auf dem Blech verteilen und im Ofen rösten.', PHOTO);
  ({ slug } = await saveDraft(page));
  await page.getByRole('button', { name: 'Veröffentlichen' }).click();
  await expect(page.getByRole('button', { name: 'Zurück auf Entwurf' })).toBeVisible();

  await startRecipe(page, draftTitle);
  await page.getByLabel('Koch-/Backzeit in Minuten').fill('');
  await addLine(page, { ingredient: `Quarkersatz ${suffix}`, amount: '100', unit: 'g', createIn: 'Kühlregal' });
  await addStep(page, 'Alles verrühren.');
  ({ slug: draftSlug } = await saveDraft(page));

  await context.close();
});

function ingredientLines(page: Page) {
  return page.getByRole('region', { name: 'Zutaten' }).getByRole('listitem');
}

function servingsValue(page: Page) {
  return page.getByRole('group', { name: 'Portionen' }).getByRole('status');
}

async function stepServings(page: Page, button: 'Weniger Portionen' | 'Mehr Portionen', times: number) {
  const control = page.getByRole('group', { name: 'Portionen' }).getByRole('button', { name: button });
  for (let i = 0; i < times; i++) await control.click();
}

test('servings scale every quantity, stay in the URL and fall back on an invalid value', async ({ page }) => {
  await page.goto(`/rezepte/${slug}`);
  const lines = ingredientLines(page);
  await expect(servingsValue(page)).toHaveText('4');
  await expect(lines).toHaveText([
    /^200 g\s*Weizenmehl$/,
    /^1 EL\s*Olivenöl$/,
    new RegExp(`^1 TL\\s*${noValues}$`),
    /^Salz\s*nach Geschmack$/,
  ]);

  await stepServings(page, 'Weniger Portionen', 2);
  await expect(servingsValue(page)).toHaveText('2');
  await expect(lines).toHaveText([
    /^100 g\s*Weizenmehl$/,
    /^½ EL\s*Olivenöl$/,
    new RegExp(`^½ TL\\s*${noValues}$`),
    /^Salz\s*nach Geschmack$/,
  ]);
  await expect(page).toHaveURL(/[?&]portionen=2(&|$)/);

  await stepServings(page, 'Weniger Portionen', 1);
  await expect(lines.first()).toHaveText(/^50 g\s*Weizenmehl$/);
  await expect(page.getByRole('group', { name: 'Portionen' }).getByRole('button', { name: 'Weniger Portionen' })).toBeDisabled();

  await stepServings(page, 'Mehr Portionen', 19);
  await expect(page).toHaveURL(/[?&]portionen=20(&|$)/);
  await page.reload();
  await expect(servingsValue(page)).toHaveText('20');
  await expect(lines).toHaveText([
    /^1 kg\s*Weizenmehl$/,
    /^5 EL\s*Olivenöl$/,
    new RegExp(`^5 TL\\s*${noValues}$`),
    /^Salz\s*nach Geschmack$/,
  ]);
  for (const text of await lines.allTextContents()) {
    expect(text).not.toMatch(/(^|\s)0 g/);
    expect(text).not.toMatch(/\d,\d{2,}/);
  }

  await page.goto(`/rezepte/${slug}?portionen=-3`);
  await expect(servingsValue(page)).toHaveText('4');
  await expect(lines.first()).toHaveText(/^200 g\s*Weizenmehl$/);
});

test('the nutrition box names ingredients without values and is missing when none has values', async ({ page, authorPage }) => {
  await page.goto(`/rezepte/${slug}`);
  const box = page.getByRole('region', { name: 'Nährwerte pro Portion' });
  await expect(box).toContainText('kcal');
  await expect(box).toContainText(`ohne: ${noValues}`);
  await expect(box).not.toContainText('NaN');
  await expect(page.getByText('Nährwerte und Umrechnungen basierend auf USDA FoodData Central')).toBeVisible();

  await authorPage.goto(`/rezepte/${draftSlug}`);
  await expect(authorPage.getByRole('heading', { level: 1, name: draftTitle })).toBeVisible();
  await expect(authorPage.getByRole('region', { name: 'Nährwerte pro Portion' })).toHaveCount(0);
  await expect(authorPage.getByText('kcal')).toHaveCount(0);
});

test('the head links category and tag to the recipe list', async ({ page }) => {
  await page.goto(`/rezepte/${slug}`);
  await expect(page.getByRole('link', { name: 'Hauptgericht' })).toHaveAttribute('href', '/rezepte?kategorie=hauptgericht');
  // The router writes a list parameter as JSON, as the filter bar does.
  await expect(page.getByRole('link', { name: tagName })).toHaveAttribute(
    'href',
    `/rezepte?tags=${encodeURIComponent(JSON.stringify([tagName]))}`,
  );
});

test('on a desktop the ingredient column stays in view while the steps scroll', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 700 });
  await page.goto(`/rezepte/${slug}`);
  const ingredients = page.getByRole('region', { name: 'Zutaten' });
  const steps = page.getByRole('region', { name: 'Zubereitung' });
  await expect(steps.getByRole('img')).toBeVisible();
  const before = { ingredients: await ingredients.boundingBox(), steps: await steps.boundingBox() };
  expect(before.ingredients?.x).toBeLessThan(before.steps?.x ?? 0);

  await page.mouse.wheel(0, 2000);
  await expect.poll(async () => (await steps.boundingBox())?.y).toBeLessThan(0);
  const after = await ingredients.boundingBox();
  expect(after?.y).toBeGreaterThanOrEqual(0);
  expect(after?.y).toBeLessThan(700);
});

test('on a phone everything is one column without horizontal scrolling', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 740 });
  await page.goto(`/rezepte/${slug}`);
  const ingredients = await page.getByRole('region', { name: 'Zutaten' }).boundingBox();
  const steps = await page.getByRole('region', { name: 'Zubereitung' }).boundingBox();
  expect(ingredients?.x).toBe(steps?.x);
  expect((ingredients?.y ?? 0) + (ingredients?.height ?? 0)).toBeLessThanOrEqual(steps?.y ?? 0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
});

test('printing renders white paper with every ingredient and step and no controls', async ({ page }) => {
  await page.goto(`/rezepte/${slug}?portionen=2`);
  await expect(servingsValue(page)).toHaveText('2');
  await page.emulateMedia({ media: 'print' });

  await expect(page.locator('body')).toHaveCSS('background-color', 'rgb(255, 255, 255)');
  await expect(page.getByRole('banner')).toBeHidden();
  await expect(page.getByRole('button', { name: 'Mehr Portionen' })).toBeHidden();
  await expect(page.getByRole('button', { name: 'Drucken' })).toBeHidden();
  await expect(page.getByText('für 2 Portionen')).toBeVisible();
  for (const line of await ingredientLines(page).all()) await expect(line).toBeVisible();
  await expect(ingredientLines(page)).toHaveCount(4);
  const steps = page.getByRole('region', { name: 'Zubereitung' }).getByRole('listitem');
  await expect(steps).toHaveCount(2);
  for (const step of await steps.all()) await expect(step).toBeVisible();
});

test('the cook mode switch keeps the screen awake where the browser can', async ({ page, context, baseURL }) => {
  await context.grantPermissions(['screen-wake-lock'], { origin: baseURL });
  await page.goto(`/rezepte/${slug}`);
  const toggle = page.getByRole('switch', { name: 'Kochmodus' });
  await toggle.click();
  await expect(toggle).toBeChecked();
  await toggle.click();
  await expect(toggle).not.toBeChecked();
});

test('a refused Wake Lock turns the cook mode switch off and says why', async ({ page }) => {
  await page.addInitScript(() => {
    navigator.wakeLock.request = () => Promise.reject(new DOMException('Not allowed', 'NotAllowedError'));
  });
  await page.goto(`/rezepte/${slug}`);
  const toggle = page.getByRole('switch', { name: 'Kochmodus' });
  await toggle.click();
  await expect(page.getByRole('status').filter({ hasText: 'Dein Browser lässt den Bildschirm gerade nicht wach halten.' })).toBeVisible();
  await expect(toggle).not.toBeChecked();
});

test('a granted Wake Lock is requested when switched on and released when switched off', async ({ page }) => {
  await page.addInitScript(() => {
    const calls = { requested: 0, released: 0 };
    Object.assign(window, { wakeLockCalls: calls });
    navigator.wakeLock.request = () => {
      calls.requested++;
      // `as`: a stub with only the members the component uses.
      return Promise.resolve({ release: async () => void calls.released++ } as unknown as WakeLockSentinel);
    };
  });
  await page.goto(`/rezepte/${slug}`);
  const calls = () => page.evaluate(() => (window as unknown as { wakeLockCalls: { requested: number; released: number } }).wakeLockCalls);
  const toggle = page.getByRole('switch', { name: 'Kochmodus' });
  await toggle.click();
  await expect(toggle).toBeChecked();
  await expect.poll(calls).toEqual({ requested: 1, released: 0 });
  await toggle.click();
  await expect(toggle).not.toBeChecked();
  await expect.poll(calls).toEqual({ requested: 1, released: 1 });
  await expect(page.getByRole('status').filter({ hasText: 'Bildschirm' })).toHaveCount(0);
});

test('the category and tag links open the filtered recipe list inside the app', async ({ page }) => {
  await page.goto(`/rezepte/${slug}`);
  // The stepper changing the URL proves React is running.
  await stepServings(page, 'Mehr Portionen', 1);
  await expect(page).toHaveURL(/[?&]portionen=5(&|$)/);
  await page.evaluate(() => Object.assign(window, { sameDocument: true }));
  await page.getByRole('main').getByRole('link', { name: 'Hauptgericht', exact: true }).click();
  await expect(page).toHaveURL(/\/rezepte\?kategorie=hauptgericht$/);
  expect(await page.evaluate(() => 'sameDocument' in window)).toBe(true);

  await page.goBack();
  await page.getByRole('list', { name: 'Tags' }).getByRole('link', { name: tagName }).click();
  await expect(page).toHaveURL(/\/rezepte\?tags=/);
  await expect(page.getByRole('link', { name: new RegExp(title) })).toBeVisible();
  expect(await page.evaluate(() => 'sameDocument' in window)).toBe(true);
});

test('without Wake Lock support the cook mode switch is missing and nothing fails', async ({ page }) => {
  const errors: string[] = [];
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });
  page.on('pageerror', (error) => errors.push(error.message));
  await page.addInitScript(() => {
    delete (Navigator.prototype as { wakeLock?: unknown }).wakeLock;
  });

  await page.goto(`/rezepte/${slug}`);
  // The switch renders only after hydration; the stepper changing the URL proves React is running.
  await stepServings(page, 'Mehr Portionen', 1);
  await expect(page).toHaveURL(/[?&]portionen=5(&|$)/);
  await expect(page.getByRole('switch', { name: 'Kochmodus' })).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('the page carries Recipe JSON-LD, Open Graph, Twitter and a canonical link', async ({ page, stack }) => {
  await page.goto(`/rezepte/${slug}`);
  await expect(page).toHaveTitle(`${title} – JulsKitchen`);
  const jsonLd = JSON.parse((await page.locator('script[type="application/ld+json"]').textContent()) ?? '');
  expect(jsonLd).toMatchObject({
    '@context': 'https://schema.org',
    '@type': 'Recipe',
    name: title,
    prepTime: 'PT20M',
    cookTime: 'PT30M',
    totalTime: 'PT50M',
    recipeYield: '4 Portionen',
    recipeCategory: 'Hauptgericht',
    keywords: tagName,
    author: { '@type': 'Person', name: 'Jul' },
    nutrition: { '@type': 'NutritionInformation' },
  });
  expect(jsonLd.recipeIngredient).toEqual(['200 g Weizenmehl', '1 EL Olivenöl', `1 TL ${noValues}`, 'Salz nach Geschmack']);
  expect(jsonLd.recipeInstructions).toHaveLength(2);
  expect(jsonLd.recipeInstructions[0]).toMatchObject({ '@type': 'HowToStep' });

  const ogImage = await page.locator('meta[property="og:image"]').getAttribute('content');
  expect(ogImage).toMatch(new RegExp(`^${stack.E2E_CDN_URL}/images/.+/w1600\\.webp$`));
  await expect(page.locator('meta[property="og:type"]')).toHaveAttribute('content', 'article');
  await expect(page.locator('meta[name="twitter:card"]')).toHaveAttribute('content', 'summary_large_image');
  await expect(page.locator('meta[name="twitter:title"]')).toHaveAttribute('content', title);
  await expect(page.locator('meta[name="twitter:image"]')).toHaveAttribute('content', ogImage ?? '');
  const canonical = await page.locator('link[rel="canonical"]').getAttribute('href');
  expect(canonical).toMatch(new RegExp(`^https?://[^/]+/rezepte/${slug}$`));
  await expect(page.locator('meta[property="og:url"]')).toHaveAttribute('content', canonical ?? '');
});

test('a recipe without any time shows no Gesamtzeit, on its page and on its card', async ({ authorPage }) => {
  const noTimeTitle = `Ohne Uhr ${suffix}`;
  await startRecipe(authorPage, noTimeTitle);
  await authorPage.getByLabel('Arbeitszeit in Minuten').fill('');
  await authorPage.getByLabel('Koch-/Backzeit in Minuten').fill('');
  await upload(authorPage, authorPage.getByLabel('Titelfoto'), PHOTO);
  await addLine(authorPage, { ingredient: 'Salz' });
  await addStep(authorPage, 'Alles verrühren.');
  const { slug: noTimeSlug } = await saveDraft(authorPage);
  await authorPage.getByRole('button', { name: 'Veröffentlichen' }).click();
  await expect(authorPage.getByRole('button', { name: 'Zurück auf Entwurf' })).toBeVisible();

  await authorPage.goto(`/rezepte/${noTimeSlug}`);
  await expect(authorPage.getByRole('heading', { level: 1, name: noTimeTitle })).toBeVisible();
  await expect(authorPage.getByText('Schwierigkeit')).toBeVisible();
  await expect(authorPage.getByText('Gesamtzeit')).toHaveCount(0);

  await authorPage.goto(`/rezepte?q=${encodeURIComponent(noTimeTitle)}`);
  const card = authorPage.getByRole('link', { name: new RegExp(noTimeTitle) });
  await expect(card).toBeVisible();
  await expect(card).not.toContainText('Min.');
});

test('JSON-LD leaves out a time that was left empty', async ({ authorPage }) => {
  await authorPage.goto(`/rezepte/${draftSlug}`);
  const jsonLd = JSON.parse((await authorPage.locator('script[type="application/ld+json"]').textContent()) ?? '');
  expect(jsonLd.prepTime).toBe('PT20M');
  expect(jsonLd).not.toHaveProperty('cookTime');
  expect(jsonLd).not.toHaveProperty('nutrition');
});

test('the sitemap lists published recipes but no draft, robots.txt points to it', async ({ request }) => {
  const sitemap = await request.get('/sitemap.xml');
  expect(sitemap.status()).toBe(200);
  expect(sitemap.headers()['content-type']).toContain('xml');
  const xml = await sitemap.text();
  expect(xml).toContain(`/rezepte/${slug}</loc>`);
  expect(xml).not.toContain(`/rezepte/${draftSlug}</loc>`);
  for (const path of ['/rezepte', '/ueber-mich', '/impressum', '/datenschutz']) expect(xml).toContain(`${path}</loc>`);

  const robots = await (await request.get('/robots.txt')).text();
  for (const path of ['/verwaltung', '/konto', '/merkliste', '/einkaufsliste', '/api']) expect(robots).toContain(`Disallow: ${path}`);
  expect(robots).toMatch(/^Sitemap: https?:\/\/.+\/sitemap\.xml$/m);
});
