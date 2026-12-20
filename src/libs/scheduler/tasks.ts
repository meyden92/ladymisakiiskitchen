import { purgeUnverifiedMembers } from '@/db/queries/members';
// Registers the Bewertung hooks: the purge deletes accounts, and this module
// also runs outside the server entry (the Nitro plugin, `bun run task`).
import '@/db/queries/ratings';
import { backupDatabase } from './backup-database';

export const TASK_NAMES = ['backup-database', 'purge-unverified-members'] as const;
export type TaskName = (typeof TASK_NAMES)[number];

/** What a run reports for the log. */
export type TaskResult = Record<string, string | number>;

export type Task = {
  name: TaskName;
  /** Five-field cron expression, read in `timezone`. */
  cron: string;
  timezone: 'Europe/Berlin';
  /** A run still going after this long is aborted through its signal and logged as failed. */
  timeoutMs: number;
  run: (signal: AbortSignal) => Promise<TaskResult>;
};

const MINUTE_MS = 60 * 1000;

/** The fixed background tasks; there is no table and no screen for them. One entry per name, or this does not compile. */
export const TASKS: { [Name in TaskName]: Task & { name: Name } } = {
  'backup-database': {
    name: 'backup-database',
    cron: '0 3 * * *',
    timezone: 'Europe/Berlin',
    timeoutMs: 30 * MINUTE_MS,
    run: backupDatabase,
  },
  'purge-unverified-members': {
    name: 'purge-unverified-members',
    cron: '0 * * * *',
    timezone: 'Europe/Berlin',
    timeoutMs: 5 * MINUTE_MS,
    run: () => purgeUnverifiedMembers(),
  },
};
