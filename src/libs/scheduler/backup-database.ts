import { spawn } from 'node:child_process';
import { PassThrough } from 'node:stream';
import { DeleteObjectCommand, ListObjectsV2Command } from '@aws-sdk/client-s3';
import { Upload } from '@aws-sdk/lib-storage';
import { env } from '@/libs/env';
import { s3Client } from '@/libs/s3';

const RETENTION_DAYS = 30;
const DAY_MS = 24 * 60 * 60 * 1000;
const DUMP_KEY = /^julskitchen-(\d{4}-\d{2}-\d{2})\.dump$/;

/** The calendar day of `instant` in Europe/Berlin, as YYYY-MM-DD. */
function berlinDate(instant: Date): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Berlin' }).format(instant);
}

/**
 * Dumps the database into `julskitchen-<today>.dump` in the private backup
 * bucket, then deletes the dumps dated more than 30 days back. Never touches
 * the media bucket: whatever lies there is public under CDN_URL.
 */
export async function backupDatabase(signal: AbortSignal): Promise<{ key: string; bytes: number; deleted: number }> {
  const bucket = env.AWS_BACKUP_BUCKET_NAME;
  const today = berlinDate(new Date());
  const key = `julskitchen-${today}.dump`;
  const bytes = await uploadDump(bucket, key, signal);
  const deleted = await deleteDumpsBefore(bucket, Date.parse(today) - RETENTION_DAYS * DAY_MS, signal);
  return { key, bytes, deleted };
}

/**
 * DATABASE_URL as libpq's PG* variables: on the command line the password
 * would show in every process list. `sslmode` is the one query parameter
 * carried over.
 */
function libpqEnv(databaseUrl: string): Record<string, string> {
  const url = new URL(databaseUrl);
  const sslmode = url.searchParams.get('sslmode');
  return {
    PGHOST: url.hostname,
    PGPORT: url.port || '5432',
    PGUSER: decodeURIComponent(url.username),
    PGPASSWORD: decodeURIComponent(url.password),
    PGDATABASE: decodeURIComponent(url.pathname.slice(1)),
    ...(sslmode ? { PGSSLMODE: sslmode } : {}),
  };
}

/**
 * Streams `pg_dump` into `key` without a temporary file. The upload's body
 * ends only once pg_dump exited 0; a failed dump fails the upload instead, and
 * lib-storage then aborts the multipart upload, so no partial dump remains.
 * A timeout kills pg_dump through `signal`, which fails the body the same way:
 * `upload.done()` settles only after the multipart abort went through
 * (`upload.abort()` would make it reject before that request is sent).
 */
async function uploadDump(bucket: string, key: string, signal: AbortSignal): Promise<number> {
  const dump = spawn('pg_dump', ['--format=custom', '--no-owner'], {
    env: { ...process.env, ...libpqEnv(env.DATABASE_URL) },
    stdio: ['ignore', 'pipe', 'pipe'],
    signal,
  });
  const body = new PassThrough();
  let bytes = 0;
  let stderr = '';
  dump.stdout.on('data', (chunk: Buffer) => {
    bytes += chunk.length;
  });
  dump.stdout.pipe(body, { end: false });
  dump.stderr.setEncoding('utf8').on('data', (chunk: string) => {
    stderr += chunk;
  });
  dump.once('error', (error) => body.destroy(error));
  dump.once('close', (code) => (code === 0 ? body.end() : body.destroy(new Error(`pg_dump exited with ${code}: ${stderr.trim()}`))));

  const upload = new Upload({ client: s3Client, params: { Bucket: bucket, Key: key, Body: body } });
  try {
    await upload.done();
    return bytes;
  } finally {
    // After a failed upload: stop pg_dump, and with it the body (a second destroy is a no-op).
    body.destroy();
    if (dump.exitCode === null) dump.kill();
  }
}

/** Deletes every dump dated before `cutoffMs` (UTC midnight of a day); returns how many. */
async function deleteDumpsBefore(bucket: string, cutoffMs: number, signal: AbortSignal): Promise<number> {
  let deleted = 0;
  let token: string | undefined;
  do {
    const page = await s3Client.send(new ListObjectsV2Command({ Bucket: bucket, Prefix: 'julskitchen-', ContinuationToken: token }), {
      abortSignal: signal,
    });
    for (const { Key } of page.Contents ?? []) {
      const date = Key?.match(DUMP_KEY)?.[1];
      if (!Key || !date || Date.parse(date) >= cutoffMs) continue;
      await s3Client.send(new DeleteObjectCommand({ Bucket: bucket, Key }), { abortSignal: signal });
      deleted++;
    }
    token = page.NextContinuationToken;
  } while (token);
  return deleted;
}
