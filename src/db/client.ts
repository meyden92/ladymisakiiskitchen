import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool, type PoolClient } from 'pg';
import { env } from '@/libs/env';
import { withConnectionRetry } from './connection-retry';

/**
 * A pool whose every checkout retries connection errors. Both `pool.query`
 * (Drizzle's plain queries) and transactions go through `connect`, so every
 * query function gets the retry without doing anything itself. Only getting a
 * connection is retried; a query that fails on an established one is not.
 */
class RetryingPool extends Pool {
  override connect(): Promise<PoolClient>;
  override connect(callback: (err: Error | undefined, client: PoolClient | undefined, done: (release?: unknown) => void) => void): void;
  override connect(
    callback?: (err: Error | undefined, client: PoolClient | undefined, done: (release?: unknown) => void) => void,
  ): Promise<PoolClient> | undefined {
    const connected = withConnectionRetry(() => super.connect());
    if (!callback) return connected;
    connected.then(
      // `as`: pg passes `done`'s argument straight to release(), which takes an Error or a boolean.
      (client) => callback(undefined, client, (release) => client.release(release as Error | boolean | undefined)),
      (error: Error) => callback(error, undefined, () => {}),
    );
    return undefined;
  }
}

/**
 * The one pool of the process, created when this module is first imported.
 * `db` stays internal to `src/db/`: call sites import query functions from
 * `src/db/queries/*`, never `db` itself.
 */
function createPool(): Pool {
  const pool = new RetryingPool({
    connectionString: env.DATABASE_URL,
    connectionTimeoutMillis: 5000,
    keepAlive: true,
    idleTimeoutMillis: 30_000,
  });
  // pg-pool emits 'error' when an idle client's socket fails (e.g. NetBird resets
  // the peer). It has already dropped that client; without a listener the
  // unhandled event would crash the server.
  pool.on('error', (error) => console.error('[db] idle client error', error));
  return pool;
}

// Drizzle 1.0 takes a single config object with `client`.
export const db = drizzle({ client: createPool() });
export type Db = typeof db;

/**
 * The handle a `db.transaction()` callback receives. Query functions take
 * `handle: Db | Tx = db` so a write composes into a caller's transaction
 * without the query module knowing whether one is open.
 */
export type Tx = Parameters<Parameters<Db['transaction']>[0]>[0];
