import { and, count, desc, eq, inArray, lt, sql } from 'drizzle-orm';
import { ForbiddenError, UserFacingError } from '@/libs/errors';
import { type PageWindow, pageWindow } from '@/libs/paging';
import { db } from '../client';
import { account, type Role, rating, session, user, verification } from '../schema';
import { deleteUserAccount } from './auth';

export const MEMBERS_PAGE_SIZE = 50;

/** An unconfirmed account older than this is purged (`purgeUnverifiedMembers`). */
const UNVERIFIED_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;

export type MemberRow = {
  id: string;
  email: string;
  username: string | null;
  role: Role;
  createdAt: Date;
  emailVerified: boolean;
  ratingCount: number;
  avatarImageId: string | null;
  status: string | null;
};

const isMember = eq(user.role, 'member' satisfies Role);

/**
 * One page of every account, Mitglieder and Autorinnen, newest first; `q` filters by a part of the address.
 * A page past the last answers the last, `page` says which.
 */
export async function listMembersPage({
  q,
  page,
}: {
  q: string;
  page: number;
}): Promise<{ rows: MemberRow[]; total: number } & PageWindow> {
  // strpos, not LIKE: `_` and `%` are ordinary characters in an address and a Benutzername.
  const where =
    q === '' ? undefined : sql`(strpos(${user.email}, ${q.toLowerCase()}) > 0 or strpos(lower(${user.username}), ${q.toLowerCase()}) > 0)`;
  const [totals] = await db.select({ total: count() }).from(user).where(where);
  const total = totals?.total ?? 0;
  const window = pageWindow(page, total, MEMBERS_PAGE_SIZE);
  const rows = await db
    .select({
      id: user.id,
      email: user.email,
      username: user.username,
      role: user.role,
      createdAt: user.createdAt,
      emailVerified: user.emailVerified,
      avatarImageId: user.avatarImageId,
      status: user.status,
    })
    .from(user)
    .where(where)
    .orderBy(desc(user.createdAt), user.id)
    .limit(MEMBERS_PAGE_SIZE)
    .offset(window.offset);
  const ratingCounts = await countRatings(rows.map((row) => row.id));
  return { rows: rows.map((row) => ({ ...row, ratingCount: ratingCounts.get(row.id) ?? 0 })), total, ...window };
}

async function countRatings(userIds: string[]): Promise<Map<string, number>> {
  if (userIds.length === 0) return new Map();
  const rows = await db
    .select({ userId: rating.userId, total: count() })
    .from(rating)
    .where(inArray(rating.userId, userIds))
    .groupBy(rating.userId);
  return new Map(rows.map((row) => [row.userId, row.total]));
}

/** Deletes a Mitglied's account for good, as its own deletion would; refuses the author's. */
export async function deleteMemberAccount(userId: string): Promise<void> {
  if (!(await deleteUserAccount(userId, isMember))) throw new UserFacingError('Dieses Mitglied gibt es nicht mehr.', 404);
}

/**
 * Opens a Mitglied account without a password for an invitation: its owner
 * sets the password through the link of the invitation mail. An open
 * invitation (unconfirmed, no password) is kept so the mail can go out again;
 * any other account under the address is refused.
 */
export async function createInvitedAccount(email: string): Promise<void> {
  const address = email.toLowerCase();
  const inserted = await db
    .insert(user)
    .values({ id: crypto.randomUUID(), email: address, name: '', emailVerified: false, role: 'member' })
    .onConflictDoNothing({ target: user.email })
    .returning({ id: user.id });
  if (inserted.length > 0) return;
  const [existing] = await db
    .select({ emailVerified: user.emailVerified, credentialId: account.id })
    .from(user)
    .leftJoin(account, and(eq(account.userId, user.id), eq(account.providerId, 'credential')))
    .where(eq(user.email, address));
  if (!existing || existing.emailVerified || existing.credentialId !== null) {
    throw new UserFacingError('Für diese Adresse gibt es schon ein Konto.', 409);
  }
}

/**
 * Gives `userId` the role `role` on behalf of the Autorin `actorId`. Nobody
 * changes their own role, so the acting Autorin always remains one. The
 * Autorinnen rows are locked first: two Autorinnen demoting each other at the
 * same time would otherwise leave none. Only a confirmed account becomes an
 * Autorin: whoever registered an unconfirmed address may not own it.
 */
export async function setAccountRole(actorId: string, userId: string, role: Role): Promise<void> {
  if (actorId === userId) throw new UserFacingError('Deine eigene Rolle kannst du nicht ändern.');
  await db.transaction(async (tx) => {
    const authors = await tx
      .select({ id: user.id })
      .from(user)
      .where(eq(user.role, 'author' satisfies Role))
      .for('update');
    if (!authors.some((row) => row.id === actorId)) throw new ForbiddenError();
    const [target] = await tx.select({ emailVerified: user.emailVerified }).from(user).where(eq(user.id, userId)).for('update');
    if (!target) throw new UserFacingError('Dieses Konto gibt es nicht mehr.', 404);
    if (role === 'author' && !target.emailVerified) {
      throw new UserFacingError('Erst wenn die E-Mail-Adresse bestätigt ist, kann das Konto Autorin werden.');
    }
    await tx.update(user).set({ role, updatedAt: new Date() }).where(eq(user.id, userId));
  });
}

/**
 * Deletes every account still unconfirmed 7 days after registration, then
 * every expired session and verification token. Returns how many of each.
 */
export async function purgeUnverifiedMembers(now = new Date()): Promise<{ accounts: number; sessions: number; verifications: number }> {
  const due = and(eq(user.emailVerified, false), lt(user.createdAt, new Date(now.getTime() - UNVERIFIED_MAX_AGE_MS)));
  const stale = await db.select({ id: user.id }).from(user).where(due);
  let accounts = 0;
  // Checked again at delete time: confirming the address meanwhile saves the account.
  for (const account of stale) if (await deleteUserAccount(account.id, due)) accounts++;
  const sessions = await db.delete(session).where(lt(session.expiresAt, now)).returning({ id: session.id });
  const verifications = await db.delete(verification).where(lt(verification.expiresAt, now)).returning({ id: verification.id });
  return { accounts, sessions: sessions.length, verifications: verifications.length };
}
