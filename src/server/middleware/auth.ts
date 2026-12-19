import { createMiddleware } from '@tanstack/react-start';
import { z } from 'zod';

// The guards are lazy-imported inside `.server()` so this module, which reaches
// the client bundle through `appMiddleware`, never pulls in better-auth or `db`.

export const memberMiddleware = createMiddleware({ type: 'function' }).server(async ({ next }) => {
  const { getRequestHeaders } = await import('@tanstack/react-start/server');
  const { requireMember } = await import('@/libs/auth/guards');
  return next({ context: { user: await requireMember(getRequestHeaders()) } });
});

export const authorMiddleware = createMiddleware({ type: 'function' }).server(async ({ next }) => {
  const { getRequestHeaders } = await import('@tanstack/react-start/server');
  const { requireAuthor } = await import('@/libs/auth/guards');
  return next({ context: { user: await requireAuthor(getRequestHeaders()) } });
});

const authedContextSchema = z.object({ user: z.object({ id: z.string().min(1) }) });

/**
 * The signed-in account's id inside a handler behind `auth: 'member'` or
 * `'author'`. The context arrives untyped through `appMiddleware`'s array, so
 * it is narrowed here.
 */
export function userIdFromCtx(context: unknown): string {
  const parsed = authedContextSchema.safeParse(context);
  // Only reachable from a handler whose server function says `auth: 'none'`.
  if (!parsed.success) throw new Error('userIdFromCtx needs an authenticated context');
  return parsed.data.user.id;
}
