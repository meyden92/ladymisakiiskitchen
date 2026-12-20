import { setTimeout as sleep } from 'node:timers/promises';

const CONNECTION_ERROR_CODES = new Set(['ECONNREFUSED', 'ETIMEDOUT', 'ECONNRESET']);

/**
 * Thrown by pg and pg-pool without a code when a connection drops or is not
 * established in time. Deliberately absent: pg-pool's 'timeout exceeded when
 * trying to connect', which means every client is busy, not a failed connection.
 */
const CONNECTION_ERROR_MESSAGES = new Set(['Connection terminated unexpectedly', 'Connection terminated due to connection timeout']);

/** The pause before each retry; one retry per entry. */
const RETRY_DELAYS_MS = [200, 600, 1500];

function isConnectionError(error: unknown): boolean {
  if (!(error instanceof Error)) return false;
  if (CONNECTION_ERROR_MESSAGES.has(error.message)) return true;
  return 'code' in error && typeof error.code === 'string' && CONNECTION_ERROR_CODES.has(error.code);
}

/**
 * Runs `fn`, retrying it when it fails to establish a database connection.
 * NetBird builds a peer connection only on demand, so the first connection
 * after an idle period can fail (ADR 0003). Any other error is thrown at once.
 */
export async function withConnectionRetry<T>(fn: () => Promise<T>): Promise<T> {
  for (const delayMs of RETRY_DELAYS_MS) {
    try {
      return await fn();
    } catch (error) {
      if (!isConnectionError(error)) throw error;
      await sleep(delayMs);
    }
  }
  return fn();
}
