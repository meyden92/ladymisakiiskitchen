import { and, count, desc, eq, inArray, lt, sql } from 'drizzle-orm';
import { UserFacingError } from '@/libs/errors';
import { type PageWindow, pageWindow } from '@/libs/paging';
import { db } from '../client';
import { type Role, rating, session, user, verification } from '../schema';
import { deleteUserAccount } from './auth';

export const MEMBERS_PAGE_SIZE = 50;

/** An unconfirmed account older than this is purged (`purgeUnverifiedMembers`). */
const UNVERIFIED_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;

export type MemberRow = { id: string; email: string; createdAt: Date; emailVerified: boolean; ratingCount: number };

const isMember = eq(user.role, 'member' satisfies Role);

/**
 * One page of the Mitglieder, newest first; `q` filters by a part of the address. The author is no Mitglied and never listed.
 * A page past the last answers the last, `page` says which.
 */
export async function listMembersPage({
  q,
  page,
}: {
  q: string;
  page: number;
}): Promise<{ rows: MemberRow[]; total: number } & PageWindow> {
  // strpos, not LIKE: `_` and `%` are ordinary characters in an address.
  const where = q === '' ? isMember : and(isMember, sql`strpos(${user.email}, ${q.toLowerCase()}) > 0`);
  const [totals] = await db.select({ total: count() }).from(user).where(where);
  const total = totals?.total ?? 0;
  const window = pageWindow(page, total, MEMBERS_PAGE_SIZE);
  const rows = await db
    .select({ id: user.id, email: user.email, createdAt: user.createdAt, emailVerified: user.emailVerified })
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
  const [member] = await db
    .select({ id: user.id })
    .from(user)
    .where(and(eq(user.id, userId), isMember));
  if (!member) throw new UserFacingError('Dieses Mitglied gibt es nicht mehr.', 404);
  await deleteUserAccount(member.id);
}

/**
 * Deletes every account still unconfirmed 7 days after registration, then
 * every expired session and verification token. Returns how many of each.
 */
export async function purgeUnverifiedMembers(now = new Date()): Promise<{ accounts: number; sessions: number; verifications: number }> {
  const stale = await db
    .select({ id: user.id })
    .from(user)
    .where(and(eq(user.emailVerified, false), lt(user.createdAt, new Date(now.getTime() - UNVERIFIED_MAX_AGE_MS))));
  for (const account of stale) await deleteUserAccount(account.id);
  const sessions = await db.delete(session).where(lt(session.expiresAt, now)).returning({ id: session.id });
  const verifications = await db.delete(verification).where(lt(verification.expiresAt, now)).returning({ id: verification.id });
  return { accounts: stale.length, sessions: sessions.length, verifications: verifications.length };
}
