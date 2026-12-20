import { Cron } from 'croner';
import { TASKS, type Task, type TaskName, type TaskResult } from './tasks';

/** How long a shutdown waits for running tasks. */
const SHUTDOWN_GRACE_MS = 30_000;

export type TaskOutcome = { status: 'succeeded'; result: TaskResult } | { status: 'failed'; error: string } | { status: 'skipped' };

/** A running task maps to a promise that settles when the task itself has finished, timed out or not. */
type SchedulerState = { jobs: Cron[]; running: Map<TaskName, Promise<void>> };

declare global {
  var julskitchenScheduler: SchedulerState | undefined;
}

// On globalThis: the dev server evaluates the server modules again after a
// change, while the timers and runs of the first evaluation go on. Those timers
// keep calling the first evaluation's task code, so a changed task only runs on
// its schedule after a restart of the dev server.
globalThis.julskitchenScheduler ??= { jobs: [], running: new Map() };
const { jobs, running } = globalThis.julskitchenScheduler;

/** One JSON line per event, so the logs can be filtered by task and event. */
function log(level: 'info' | 'error', entry: Record<string, unknown>): void {
  const line = JSON.stringify({ scope: 'scheduler', ...entry });
  if (level === 'error') console.error(line);
  else console.info(line);
}

/**
 * Runs `task` unless a run of it is still going. Never throws: a failure or
 * timeout is logged and answered as `failed`, so no task can take the server down.
 * A timed-out run counts as going until its promise settles, so a task that
 * does not stop at its signal never runs twice at once.
 */
async function runTask(task: Task, trigger: 'schedule' | 'once'): Promise<TaskOutcome> {
  if (running.has(task.name)) {
    log('info', { task: task.name, event: 'skipped', reason: 'previous run still going' });
    return { status: 'skipped' };
  }
  const started = performance.now();
  const durationMs = () => Math.round(performance.now() - started);
  log('info', { task: task.name, event: 'started', trigger });
  const controller = new AbortController();
  const work = task.run(controller.signal);
  const settled = work.then(
    () => undefined,
    () => undefined,
  );
  running.set(task.name, settled);
  void settled.then(() => running.delete(task.name));

  const timedOut = new Promise<never>((_, reject) => {
    controller.signal.addEventListener('abort', () => reject(controller.signal.reason), { once: true });
  });
  const timer = setTimeout(() => controller.abort(new Error(`timed out after ${task.timeoutMs} ms`)), task.timeoutMs);
  try {
    const result = await Promise.race([work, timedOut]);
    log('info', { task: task.name, event: 'succeeded', durationMs: durationMs(), result });
    return { status: 'succeeded', result };
  } catch (error) {
    const message = error instanceof Error ? (error.stack ?? error.message) : String(error);
    log('error', { task: task.name, event: 'failed', durationMs: durationMs(), error: message });
    return { status: 'failed', error: message };
  } finally {
    clearTimeout(timer);
  }
}

/** Schedules every task, once per process; returns at once. Called by the Nitro plugin when the server boots. */
export function startScheduler(): void {
  if (jobs.length > 0) return;
  for (const task of Object.values(TASKS)) {
    const job = new Cron(task.cron, { name: task.name, timezone: task.timezone }, () => void runTask(task, 'schedule'));
    jobs.push(job);
    log('info', { task: task.name, event: 'scheduled', cron: task.cron, timezone: task.timezone, nextRun: job.nextRun()?.toISOString() });
  }
}

/** Stops the schedule and waits up to 30 s for running tasks; for the server's shutdown. */
export async function stopScheduler(): Promise<void> {
  for (const job of jobs.splice(0)) job.stop();
  if (running.size === 0) return;
  log('info', { event: 'draining', tasks: [...running.keys()] });
  let timer: ReturnType<typeof setTimeout> | undefined;
  await Promise.race([Promise.all(running.values()), new Promise((resolve) => (timer = setTimeout(resolve, SHUTDOWN_GRACE_MS)))]);
  clearTimeout(timer);
  if (running.size > 0) log('error', { event: 'shutdown with tasks still running', tasks: [...running.keys()] });
}

/**
 * Runs one task now, outside its schedule (`bun run task <name>`). Returns
 * only once the task has finished, also after a timeout, so the process can
 * exit without cutting off its cleanup (a backup's multipart abort).
 */
export async function runTaskOnce(name: TaskName): Promise<TaskOutcome> {
  const outcome = await runTask(TASKS[name], 'once');
  await running.get(name);
  return outcome;
}
