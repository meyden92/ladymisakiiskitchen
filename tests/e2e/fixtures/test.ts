import { randomInt } from 'node:crypto';
import { S3Client } from '@aws-sdk/client-s3';
import { test as base, type Page } from '@playwright/test';
import { S3_REGION, type StackEnv, stackEnv } from '../stack-env';
import { createTestDb, type TestDb } from './db';
import { createMailbox, type Mailbox } from './mailbox';

/**
 * A random private address per browser and API context. The stack trusts one
 * proxy hop (`TRUSTED_PROXY_HOPS: 1`), so every context gets its own
 * rate-limit bucket.
 */
export function clientIpHeader(): { 'x-forwarded-for': string } {
  return { 'x-forwarded-for': `10.${randomInt(256)}.${randomInt(256)}.${randomInt(1, 255)}` };
}

type TestFixtures = {
  /** A signed-out page in its own context and address. */
  emptyPage: Page;
};

type WorkerFixtures = {
  stack: StackEnv;
  /** S3 client on the stack's RustFS, with both bucket names. */
  bucket: { client: S3Client; name: string; backupName: string };
  /** See `createTestDb`: reads, and the few writes no screen can make. */
  db: TestDb;
  /** Mailpit: `latestTo(address)` and `extractLink(mail)`. */
  mailbox: Mailbox;
};

/** The suite's `test`. Every spec imports this instead of Playwright's. */
export const test = base.extend<TestFixtures, WorkerFixtures>({
  // The built-in `page`, `context` and `request` get a fresh address per test too.
  // biome-ignore lint/correctness/noEmptyPattern: Playwright requires the destructuring pattern.
  extraHTTPHeaders: async ({}, use) => use(clientIpHeader()),

  // biome-ignore lint/correctness/noEmptyPattern: Playwright requires the destructuring pattern.
  stack: [async ({}, use) => use(stackEnv()), { scope: 'worker' }],

  bucket: [
    async ({ stack }, use) => {
      const client = new S3Client({
        endpoint: stack.E2E_S3_ENDPOINT,
        region: S3_REGION,
        forcePathStyle: true,
        credentials: { accessKeyId: stack.E2E_S3_ACCESS_KEY_ID, secretAccessKey: stack.E2E_S3_SECRET_ACCESS_KEY },
      });
      await use({ client, name: stack.E2E_S3_BUCKET, backupName: stack.E2E_S3_BACKUP_BUCKET });
      client.destroy();
    },
    { scope: 'worker' },
  ],

  db: [
    async ({ stack }, use) => {
      const { db, close } = createTestDb(stack.E2E_DATABASE_URL);
      await use(db);
      await close();
    },
    { scope: 'worker' },
  ],

  mailbox: [async ({ stack }, use) => use(createMailbox(stack.E2E_MAILPIT_URL)), { scope: 'worker' }],

  emptyPage: async ({ browser }, use) => {
    const context = await browser.newContext({ extraHTTPHeaders: clientIpHeader() });
    await use(await context.newPage());
    await context.close();
  },
});
