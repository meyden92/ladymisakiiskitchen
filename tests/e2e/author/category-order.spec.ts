import { randomUUID } from 'node:crypto';
import { expect } from '@playwright/test';
import { category } from '../../../src/db/schema';
import { test } from '../fixtures/test';

test('a reorder from a list that misses a category keeps every position unique and puts the missing one after the list', async ({
  authorPage: page,
  db,
}) => {
  const id = `z${randomUUID().slice(0, 8)}`;
  const first = `Brunch ${id}`;
  const second = `Vesper ${id}`;
  const missing = `Nachschlag ${id}`;
  await page.goto('/verwaltung/kategorien');
  for (const name of [first, second]) {
    await page.getByLabel('Neue Kategorie').fill(name);
    await page.getByRole('button', { name: 'Anlegen' }).click();
    await expect(page.getByRole('listitem').filter({ hasText: name })).toBeVisible();
  }
  // Another tab created a category and moved it to the top after this page loaded its list.
  await db.insert(category).values({ id: randomUUID(), name: missing, slug: `nachschlag-${id}`, position: 0 });

  const ours = page.getByRole('listitem').filter({ hasText: id });
  const [saved] = await Promise.all([
    page.waitForResponse((r) => r.url().includes('/_serverFn/') && r.request().method() === 'POST'),
    (async () => {
      await ours.filter({ hasText: second }).getByRole('button', { name: 'Ziehen zum Sortieren' }).focus();
      // The list announces each step in its live region; the next key waits for it.
      const announcement = page.getByRole('status').filter({ hasText: `„${second}“` });
      await page.keyboard.press('Space');
      const position = new RegExp(`„${second}“ (aufgenommen, Position|ist jetzt auf Position) (\\d+) von \\d+\\.`);
      await expect(announcement).toHaveText(position);
      const from = Number(position.exec((await announcement.textContent()) ?? '')?.[2]);
      await page.keyboard.press('ArrowUp');
      await expect(announcement).toHaveText(new RegExp(`ist jetzt auf Position ${from - 1} von`));
      await page.keyboard.press('Space');
      await expect(announcement).toHaveText(/abgelegt/);
    })(),
  ]);
  expect(saved.status()).toBe(200);

  await page.reload();
  await expect(ours).toHaveText([new RegExp(second), new RegExp(first), new RegExp(missing)]);
});
