import { z } from 'zod';

// Server-only module. Do NOT import from client components.
// Variables a later ticket needs stay optional until that ticket makes them required.
const envSchema = z.object({
  DATABASE_URL: z.string().min(1),
  BETTER_AUTH_SECRET: z.string().min(32).optional(),
  BETTER_AUTH_URL: z.url().optional(),
  AWS_ACCESS_KEY_ID: z.string().min(1).optional(),
  AWS_SECRET_ACCESS_KEY: z.string().min(1).optional(),
  AWS_REGION: z.string().min(1).optional(),
  AWS_ENDPOINT: z.string().min(1).optional(),
  // Public media bucket, served under CDN_URL.
  AWS_BUCKET_NAME: z.string().min(1).optional(),
  // Private bucket for database backups; never the media bucket.
  AWS_BACKUP_BUCKET_NAME: z.string().min(1).optional(),
  // Public base URL of the media bucket. Read at runtime and handed to the
  // browser via the snapshot in libs/runtime-config, so one image serves any domain.
  CDN_URL: z.url().optional(),
  SMTP_HOST: z.string().min(1).optional(),
  SMTP_PORT: z.coerce.number().int().positive().optional(),
  // `true` for implicit TLS (port 465), `false` for plain SMTP (Mailpit in E2E).
  SMTP_SECURE: z.stringbool().optional(),
  SMTP_USER: z.string().min(1).optional(),
  SMTP_PASSWORD: z.string().min(1).optional(),
  MAIL_FROM: z.string().min(1).optional(),
  TRUSTED_PROXY_HOPS: z.coerce.number().int().min(0).default(0),
  BUILD_COMMIT: z.string().optional(),
  BUILD_TIME: z.string().optional(),
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
});

type Env = z.infer<typeof envSchema>;

let cached: Env | undefined;

function validateEnv(): Env {
  const result = envSchema.safeParse(process.env);
  if (!result.success) {
    const details = result.error.issues.map((issue) => `  - ${issue.path.join('.')}: ${issue.message}`).join('\n');
    throw new Error(`Invalid or missing environment variables:\n${details}`);
  }
  return result.data;
}

// Lazy validation on first property access, so importing this module never
// evaluates process.env at build time.
// `as`: the Proxy target is a stand-in; every read goes through `get`.
export const env: Env = new Proxy({} as Env, {
  get(_, prop) {
    cached ??= validateEnv();
    // `as`: Proxy traps receive keys as `string | symbol`.
    return cached[prop as keyof Env];
  },
});
