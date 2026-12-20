import 'dotenv/config';
import { defineConfig } from 'drizzle-kit';

export default defineConfig({
  dialect: 'postgresql',
  schema: './src/db/schema/index.ts',
  out: './drizzle',
  // `!`: drizzle-kit reports a missing URL itself.
  dbCredentials: { url: process.env.DATABASE_URL! },
});
