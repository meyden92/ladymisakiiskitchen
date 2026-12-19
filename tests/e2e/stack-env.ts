/**
 * The disposable stack as the suite sees it. `scripts/e2e/run.ts` starts the
 * stack and hands its details to Playwright through these variables; the config
 * and the fixtures read them through `stackEnv()`, never anything else, so the
 * suite cannot drift onto the dev database or dev server.
 */
export const STACK_ENV_KEYS = [
  /** App origin, `http://localhost:<port>`. */
  'E2E_BASE_URL',
  /** Postgres on its published port, for the `db` fixture. */
  'E2E_DATABASE_URL',
  /** RustFS on its published port, reachable from the test process. */
  'E2E_S3_ENDPOINT',
  'E2E_S3_ACCESS_KEY_ID',
  'E2E_S3_SECRET_ACCESS_KEY',
  /** The public media bucket. */
  'E2E_S3_BUCKET',
  /** The private backup bucket. */
  'E2E_S3_BACKUP_BUCKET',
  /** The app's CDN_URL: `http://host.docker.internal:<port>/<bucket>`. Only the browser can resolve it. */
  'E2E_CDN_URL',
  /** Mailpit's API on its published port, `http://127.0.0.1:<port>`, for the `mailbox` fixture. */
  'E2E_MAILPIT_URL',
  /** The author the runner created through `auth:create-author`, for the `authorPage` fixture. */
  'E2E_AUTHOR_EMAIL',
  'E2E_AUTHOR_PASSWORD',
  /** The app's container, for specs that run a maintenance script in it (`docker exec`). */
  'E2E_APP_CONTAINER',
] as const;

export type StackEnvKey = (typeof STACK_ENV_KEYS)[number];
export type StackEnv = Record<StackEnvKey, string>;

/** RustFS ignores the region, but the S3 client needs one; matches the app's AWS_REGION. */
export const S3_REGION = 'us-east-1';

/** Reads the stack's variables, throwing if the suite was not started by `bun run test:e2e`. */
export function stackEnv(): StackEnv {
  const missing = STACK_ENV_KEYS.filter((key) => !process.env[key]);
  if (missing.length > 0) {
    throw new Error(
      `Missing ${missing.join(', ')}. The e2e suite runs only against the disposable stack: start it with \`bun run test:e2e\`.`,
    );
  }
  // `!` and `as`: every key was checked above, and fromEntries loses the key type.
  return Object.fromEntries(STACK_ENV_KEYS.map((key) => [key, process.env[key]!])) as StackEnv;
}
