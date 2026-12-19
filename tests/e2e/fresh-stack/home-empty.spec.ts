import { expect } from '@playwright/test';
import { test } from '../fixtures/test';

// Runs in the `fresh-stack` project, which finishes before any other spec
// starts (playwright.config.ts): no recipe has been published yet.
test('without published recipes the home page shows the empty state', async ({ page }) => {
  await page.goto('/');

  await expect(page.getByText('Hier erscheinen bald Juls Rezepte')).toBeVisible();
  await expect(page.getByRole('region', { name: 'Neueste Rezepte' })).toHaveCount(0);
});
