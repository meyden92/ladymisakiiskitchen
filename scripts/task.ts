/**
 * Runs one background task now, outside its schedule, as the scheduler would:
 *
 *   bun run task purge-unverified-members
 *
 * Exits 0 when the task succeeded, 1 otherwise; the task logs what happened.
 * Needs the app's environment.
 */
import { z } from 'zod';
import { runTaskOnce } from '../src/libs/scheduler';
import { TASK_NAMES } from '../src/libs/scheduler/tasks';

const name = z.enum(TASK_NAMES).safeParse(process.argv[2]);
if (!name.success) {
  console.error(`Aufruf: bun run task <${TASK_NAMES.join(' | ')}>`);
  process.exit(1);
}
const outcome = await runTaskOnce(name.data);
process.exit(outcome.status === 'succeeded' ? 0 : 1);
