import { describe, expect, test } from 'bun:test';
import { Client, DatabaseError } from 'pg';
import { withConnectionRetry } from './connection-retry';

/** A real refused connection: nothing listens on port 1 of the loopback. */
async function refusedConnectionError(): Promise<unknown> {
  return new Client({ host: '127.0.0.1', port: 1 }).connect().then(
    () => {
      throw new Error('expected the connection to be refused');
    },
    (error: unknown) => error,
  );
}

describe('withConnectionRetry', () => {
  test('a connection error on the first attempt succeeds on the second', async () => {
    const refused = await refusedConnectionError();
    let attempts = 0;

    const result = await withConnectionRetry(async () => {
      attempts++;
      if (attempts === 1) throw refused;
      return 'connected';
    });

    expect(result).toBe('connected');
    expect(attempts).toBe(2);
  });

  test('a query error is thrown at once, without a retry', async () => {
    const syntaxError = new DatabaseError('syntax error at or near "SELEC"', 0, 'error');
    syntaxError.code = '42601';
    let attempts = 0;

    const run = withConnectionRetry(async () => {
      attempts++;
      throw syntaxError;
    });

    await expect(run).rejects.toBe(syntaxError);
    expect(attempts).toBe(1);
  });

  test('after the first attempt and three retries all fail to connect, the error is passed on', async () => {
    const refused = await refusedConnectionError();
    let attempts = 0;

    const run = withConnectionRetry(async () => {
      attempts++;
      throw refused;
    });

    await expect(run).rejects.toBe(refused);
    expect(attempts).toBe(4);
  });

  test.each([
    // pg's Client, when the server or a middlebox drops the socket.
    'Connection terminated unexpectedly',
    // pg-pool, when connectionTimeoutMillis elapses while a new client connects.
    'Connection terminated due to connection timeout',
  ])('"%s" is retried', async (message) => {
    let attempts = 0;

    const result = await withConnectionRetry(async () => {
      attempts++;
      if (attempts === 1) throw new Error(message);
      return 'connected';
    });

    expect(result).toBe('connected');
    expect(attempts).toBe(2);
  });

  test('a full pool that times out waiting for a free client is not retried', async () => {
    // pg-pool's error when every client is busy; retrying would only queue the request again.
    const poolExhausted = new Error('timeout exceeded when trying to connect');
    let attempts = 0;

    const run = withConnectionRetry(async () => {
      attempts++;
      throw poolExhausted;
    });

    await expect(run).rejects.toBe(poolExhausted);
    expect(attempts).toBe(1);
  });
});
