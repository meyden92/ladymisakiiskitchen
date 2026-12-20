import { expect } from '@playwright/test';
import { eq } from 'drizzle-orm';
import { user } from '../../../src/db/schema';
import { register, uniqueEmail } from '../fixtures/accounts';
import type { TestDb } from '../fixtures/db';
import { test } from '../fixtures/test';
import { runTask } from './tasks';

const DAY_MS = 24 * 60 * 60 * 1000;

async function registeredDaysAgo(db: TestDb, email: string, days: number): Promise<void> {
  await db
    .update(user)
    .set({ createdAt: new Date(Date.now() - days * DAY_MS) })
    .where(eq(user.email, email));
}

async function accountExists(db: TestDb, email: string): Promise<boolean> {
  return (await db.select({ id: user.id }).from(user).where(eq(user.email, email))).length > 0;
}

test('purge-unverified-members deletes an account unconfirmed for 8 days and keeps one unconfirmed for 6', async ({ page, db, stack }) => {
  const stale = uniqueEmail('unbestaetigt-alt');
  const fresh = uniqueEmail('unbestaetigt-neu');
  await register(page, stale);
  await register(page, fresh);
  await registeredDaysAgo(db, stale, 8);
  await registeredDaysAgo(db, fresh, 6);

  const run = runTask(stack, 'purge-unverified-members');

  expect(run.status, run.output).toBe(0);
  expect(await accountExists(db, stale)).toBe(false);
  expect(await accountExists(db, fresh)).toBe(true);
});
