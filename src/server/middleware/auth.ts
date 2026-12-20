import { createMiddleware } from '@tanstack/react-start';
import { z } from 'zod';
import { ROLES } from '@/libs/auth/roles';
import { ForbiddenError } from '@/libs/errors';
import { idSchema } from '@/schemas/id-schema';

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

const authedContextSchema = z.object({ user: z.object({ id: idSchema, role: z.enum(ROLES) }) });

/**
 * The signed-in account's id inside a handler behind `auth: 'member'` or
 * `'author'`. The context arrives untyped through `appMiddleware`'s array, so
 * it is narrowed here.
 */
export function userIdFromCtx(context: unknown): string {
  return authedUser(context).id;
}

/** Like `userIdFromCtx`, but refuses the author: for what only members do, such as giving a Bewertung. */
export function memberIdFromCtx(context: unknown): string {
  const user = authedUser(context);
  if (user.role === 'author') throw new ForbiddenError();
  return user.id;
}

function authedUser(context: unknown): z.infer<typeof authedContextSchema>['user'] {
  const parsed = authedContextSchema.safeParse(context);
  // Only reachable from a handler whose server function says `auth: 'none'`.
  if (!parsed.success) throw new Error('This handler needs an authenticated context');
  return parsed.data.user;
}
