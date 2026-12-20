import { z } from 'zod';
import { ForbiddenError, UnauthorizedError } from '../errors';
import { auth } from './auth';
import { ROLES } from './roles';

// Server-only module. Do NOT import from client components.

const sessionUserSchema = z.object({
  id: z.string().min(1),
  email: z.string(),
  role: z.enum(ROLES),
  avatarImageId: z.string().nullable(),
  status: z.string().nullable(),
  username: z.string().nullable(),
});

/** The signed-in account as the app sees it. */
export type SessionUser = z.infer<typeof sessionUserSchema>;

/**
 * The account behind the request's session cookie, or null. The cookie cache
 * is bypassed, so the session and the role are read from the database on every
 * call: a deleted account or a changed role takes effect on the next request.
 */
export async function getOptionalUser(headers: Headers): Promise<SessionUser | null> {
  const session = await auth.api.getSession({ headers, query: { disableCookieCache: true } });
  if (!session) return null;
  return sessionUserSchema.parse(session.user);
}

/** Any signed-in account, member or author. */
export async function requireMember(headers: Headers): Promise<SessionUser> {
  const user = await getOptionalUser(headers);
  if (!user) throw new UnauthorizedError();
  return user;
}

export async function requireAuthor(headers: Headers): Promise<SessionUser> {
  const user = await requireMember(headers);
  if (user.role !== 'author') throw new ForbiddenError();
  return user;
}
