import { expect } from '@playwright/test';
import { test } from '../fixtures/test';

// The only spec that edits a page: „Über mich“ is reserved for it.
test('the author writes „Über mich“ in Markdown and the public page shows it formatted, without raw HTML', async ({ authorPage, page }) => {
  const heading = `Hallo aus der Küche ${Date.now()}`;
  await authorPage.goto('/verwaltung/seiten');
  await authorPage.getByRole('main').getByRole('link', { name: 'Über mich' }).click();
  await authorPage
    .getByLabel('Text (Markdown)')
    .fill(
      `# ${heading}\n\nIch koche gern:\n\n- Kuchen\n- Suppen\n\n[Zu den Rezepten](/rezepte)\n\n<script>window.__eingeschleust = true</script>\n`,
    );
  await authorPage.getByRole('tab', { name: 'Vorschau' }).click();
  await expect(authorPage.getByRole('tabpanel').getByRole('heading', { name: heading })).toBeVisible();
  await authorPage.getByRole('button', { name: 'Speichern' }).click();
  await expect(authorPage.getByText('Die Seite ist gespeichert.')).toBeVisible();

  await page.goto('/ueber-mich');
  const main = page.getByRole('main');
  await expect(main.getByRole('heading', { level: 1, name: 'Über mich' })).toBeVisible();
  await expect(main.getByRole('heading', { level: 2, name: heading })).toBeVisible();
  await expect(main.getByRole('listitem')).toHaveText(['Kuchen', 'Suppen']);
  await expect(main.getByRole('link', { name: 'Zu den Rezepten' })).toHaveAttribute('href', '/rezepte');
  expect(await page.content()).not.toContain('__eingeschleust');
  expect(await page.evaluate(() => '__eingeschleust' in window)).toBe(false);
});

test('the footer links lead to „Über mich“, Impressum and Datenschutz, seeded with placeholders', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('contentinfo').getByRole('link', { name: 'Impressum' }).click();
  await expect(page).toHaveURL('/impressum');
  await expect(page.getByRole('heading', { level: 1, name: 'Impressum' })).toBeVisible();
  await expect(page.getByRole('main')).toContainText('§ 5 DDG');

  await page.getByRole('contentinfo').getByRole('link', { name: 'Datenschutz' }).click();
  await expect(page).toHaveURL('/datenschutz');
  await expect(page.getByRole('heading', { level: 1, name: 'Datenschutz' })).toBeVisible();
  await expect(page.getByRole('main')).toContainText('USDA FoodData Central');

  await page.getByRole('contentinfo').getByRole('link', { name: 'Über mich' }).click();
  await expect(page).toHaveURL('/ueber-mich');
  await expect(page.getByRole('heading', { level: 1, name: 'Über mich' })).toBeVisible();
});

test('a refused save shows a German message, never the server internals', async ({ authorPage }) => {
  await authorPage.goto('/verwaltung/seiten/impressum');
  await expect(authorPage.getByLabel('Text (Markdown)')).toBeEditable();
  // The request arrives with a page that does not exist, so the server's validation refuses it.
  await authorPage.route('**/_serverFn/**', async (route) => {
    await route.continue({ postData: (route.request().postData() ?? '').replace('"impressum"', '"gibtsnicht"') });
  });
  await authorPage.getByRole('button', { name: 'Speichern' }).click();
  await expect(authorPage.getByText('Das hat gerade nicht geklappt. Versuch es gleich noch einmal.')).toBeVisible();
  await expect(authorPage.getByText('invalid_value')).toHaveCount(0);
});
