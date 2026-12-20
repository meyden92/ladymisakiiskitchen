import { DeleteObjectCommand, HeadObjectCommand, ListObjectsV2Command, PutObjectCommand, type S3Client } from '@aws-sdk/client-s3';
import { expect } from '@playwright/test';
import { test } from '../fixtures/test';
import { runTask } from './tasks';

// Both tests run `backup-database` and look at the same dump of today.
test.describe.configure({ mode: 'serial' });

const DAY_MS = 24 * 60 * 60 * 1000;

/** The name of the dump `backup-database` writes `daysAgo` days back, dated in Europe/Berlin. */
function dumpKey(daysAgo = 0): string {
  const date = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Berlin' }).format(new Date(Date.now() - daysAgo * DAY_MS));
  return `julskitchen-${date}.dump`;
}

async function keysIn(client: S3Client, bucket: string): Promise<string[]> {
  const listed = await client.send(new ListObjectsV2Command({ Bucket: bucket }));
  return (listed.Contents ?? []).flatMap((object) => (object.Key ? [object.Key] : []));
}

async function sizeOf(client: S3Client, bucket: string, key: string): Promise<number | undefined> {
  const head = await client.send(new HeadObjectCommand({ Bucket: bucket, Key: key }));
  return head.ContentLength;
}

test('backup-database stores today’s dump in the backup bucket only and drops dumps older than 30 days', async ({ stack, bucket }) => {
  for (const key of [dumpKey(31), dumpKey(29)]) {
    await bucket.client.send(new PutObjectCommand({ Bucket: bucket.backupName, Key: key, Body: 'alte Sicherung' }));
  }

  const run = runTask(stack, 'backup-database');

  expect(run.status, run.output).toBe(0);
  expect(await sizeOf(bucket.client, bucket.backupName, dumpKey())).toBeGreaterThan(0);
  const backups = await keysIn(bucket.client, bucket.backupName);
  expect(backups).toContain(dumpKey(29));
  expect(backups).not.toContain(dumpKey(31));
  expect((await keysIn(bucket.client, bucket.name)).filter((key) => key.endsWith('.dump'))).toEqual([]);
});

test('a failing backup is logged, the server keeps answering, and the next run works', async ({ stack, bucket, request }) => {
  await bucket.client.send(new DeleteObjectCommand({ Bucket: bucket.backupName, Key: dumpKey() }));

  const failed = runTask(stack, 'backup-database', { AWS_BACKUP_BUCKET_NAME: 'julskitchen-e2e-gibt-es-nicht' });

  expect(failed.status, failed.output).toBe(1);
  expect(failed.output).toMatch(/"task":"backup-database".*"event":"failed"/);
  expect((await request.get('/api/health')).status()).toBe(200);
  expect(await keysIn(bucket.client, bucket.backupName)).not.toContain(dumpKey());

  const next = runTask(stack, 'backup-database');

  expect(next.status, next.output).toBe(0);
  expect(await sizeOf(bucket.client, bucket.backupName, dumpKey())).toBeGreaterThan(0);
});
