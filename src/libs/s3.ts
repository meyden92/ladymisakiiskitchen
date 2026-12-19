import { S3Client } from '@aws-sdk/client-s3';
import { z } from 'zod';
import { env } from './env';

// The S3 variables stay optional in `env` until the photo ticket (#7) makes
// them required; until then the client checks the ones it needs itself.
const s3Config = z
  .object({
    AWS_REGION: z.string(),
    AWS_ENDPOINT: z.string(),
    AWS_ACCESS_KEY_ID: z.string(),
    AWS_SECRET_ACCESS_KEY: z.string(),
  })
  .parse({
    AWS_REGION: env.AWS_REGION,
    AWS_ENDPOINT: env.AWS_ENDPOINT,
    AWS_ACCESS_KEY_ID: env.AWS_ACCESS_KEY_ID,
    AWS_SECRET_ACCESS_KEY: env.AWS_SECRET_ACCESS_KEY,
  });

/** One client for both buckets: media (`AWS_BUCKET_NAME`) and backups (`AWS_BACKUP_BUCKET_NAME`). */
export const s3Client = new S3Client({
  region: s3Config.AWS_REGION,
  endpoint: s3Config.AWS_ENDPOINT,
  forcePathStyle: true,
  credentials: {
    accessKeyId: s3Config.AWS_ACCESS_KEY_ID,
    secretAccessKey: s3Config.AWS_SECRET_ACCESS_KEY,
  },
});
