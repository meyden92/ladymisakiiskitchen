import { spawnSync } from 'node:child_process';
import type { StackEnv } from '../stack-env';

/** Runs `bun run task <name>` in the app container, as an operator would. */
export function runTask(stack: StackEnv, name: string) {
  const result = spawnSync('docker', ['exec', stack.E2E_APP_CONTAINER, 'bun', 'run', 'task', name], { encoding: 'utf8' });
  return { status: result.status, output: `${result.stdout}${result.stderr}` };
}
