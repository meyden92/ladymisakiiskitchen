import { definePlugin } from 'nitro';
import { env } from '@/libs/env';
import { startScheduler, stopScheduler } from '@/libs/scheduler';

// Nitro startup plugin: schedules the background tasks without delaying the
// boot, and on shutdown (SIGTERM closes the server, then the `close` hook)
// lets running tasks finish for up to 30 s.
export default definePlugin((nitroApp) => {
  if (!env.SCHEDULER_ENABLED) {
    console.info(JSON.stringify({ scope: 'scheduler', event: 'disabled' }));
    return;
  }
  startScheduler();
  nitroApp.hooks.hook('close', () => stopScheduler());
});
