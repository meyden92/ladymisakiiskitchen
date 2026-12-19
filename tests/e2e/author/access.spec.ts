import { randomUUID } from 'node:crypto';
import { expect } from '@playwright/test';
import { eq } from 'drizzle-orm';
import { tag } from '../../../src/db/schema';
import { test } from '../fixtures/test';

for (const path of ['/verwaltung/zutaten', '/verwaltung/kategorien', '/verwaltung/tags']) {
  test(`a member on ${path} is sent to the 403 page`, async ({ memberPage }) => {
    await memberPage.goto(path);
    await expect(memberPage).toHaveURL('/kein-zutritt');
    await expect(memberPage.getByRole('heading', { name: 'Kein Zutritt' })).toBeVisible();
  });
}

test('an author server function answers 403 to a member and changes nothing', async ({ authorPage, memberPage, db }) => {
  const name = `Nur für Jul ${randomUUID().slice(0, 8)}`;
  await authorPage.goto('/verwaltung/tags');
  await authorPage.getByLabel('Neuer Tag').fill(name);
  const [call] = await Promise.all([
    authorPage.waitForRequest((request) => request.url().includes('/_serverFn/') && request.method() === 'POST'),
    authorPage.getByRole('button', { name: 'Anlegen' }).click(),
  ]);
  await expect(authorPage.getByRole('listitem').filter({ hasText: name })).toBeVisible();
  await authorPage.getByRole('listitem').filter({ hasText: name }).getByRole('button', { name: 'Löschen' }).click();
  await authorPage.getByRole('alertdialog').getByRole('button', { name: 'Löschen' }).click();
  await expect(authorPage.getByRole('listitem').filter({ hasText: name })).toHaveCount(0);

  // The author's "create tag" call, replayed with the member's session.
  const { cookie: _cookie, ...headers } = await call.allHeaders();
  const response = await memberPage.request.fetch(call.url(), { method: 'POST', headers, data: call.postDataBuffer() ?? undefined });

  expect(response.status()).toBe(403);
  expect(await db.select({ id: tag.id }).from(tag).where(eq(tag.name, name))).toEqual([]);
});
