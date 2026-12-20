import { spawnSync } from 'node:child_process';
import type { StackEnv } from '../stack-env';

/** Runs `bun run task <name>` in the app container, as an operator would; `env` overrides the container's environment for this run. */
export function runTask(stack: StackEnv, name: string, env: Record<string, string> = {}) {
  const overrides = Object.entries(env).flatMap(([key, value]) => ['-e', `${key}=${value}`]);
  const result = spawnSync('docker', ['exec', ...overrides, stack.E2E_APP_CONTAINER, 'bun', 'run', 'task', name], { encoding: 'utf8' });
  return { status: result.status, output: `${result.stdout}${result.stderr}` };
}
