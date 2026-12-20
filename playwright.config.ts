import { defineConfig, devices } from '@playwright/test';
import { stackEnv } from './tests/e2e/stack-env';

// Throws unless `bun run test:e2e` started the disposable stack, so the suite
// can never run against the dev server or the dev database.
const { E2E_BASE_URL } = stackEnv();

const browserUse = {
  ...devices['Desktop Chrome'],
  timezoneId: 'Europe/Berlin',
  locale: 'de-DE',
  // The app signs storage URLs for host.docker.internal; the browser has
  // to reach RustFS under that same name.
  launchOptions: { args: ['--host-resolver-rules=MAP host.docker.internal 127.0.0.1'] },
};

export default defineConfig({
  testDir: './tests/e2e',

  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: 0,
  reporter: [['html', { open: 'never' }]],

  use: {
    baseURL: E2E_BASE_URL,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    video: 'retain-on-failure',
  },

  projects: [
    {
      // Specs about the stack before any data exists (the empty home page).
      // Every other spec waits for them, so nothing can publish a recipe first.
      name: 'fresh-stack',
      testDir: './tests/e2e/fresh-stack',
      use: browserUse,
    },
    {
      name: 'chromium',
      testIgnore: ['fresh-stack/**', 'after-all/**'],
      dependencies: ['fresh-stack'],
      use: browserUse,
    },
    {
      // Specs that would disturb the others while they run (more Bewertungen,
      // recipes written past the editor). They start once every other spec is done.
      name: 'after-all',
      testDir: './tests/e2e/after-all',
      dependencies: ['chromium'],
      use: browserUse,
    },
  ],
});
