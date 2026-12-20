import { drizzleAdapter } from 'better-auth/adapters/drizzle';
import { and, eq, type SQL } from 'drizzle-orm';
import { deleteOrphanedImageObjects } from '@/libs/image-store';
import { type Db, db, type Tx } from '../client';
import * as schema from '../schema';
import { account, user } from '../schema';
import { deleteImageRows } from './images';
import { lockRatingStats } from './locks';

/**
 * better-auth's database adapter, built here so `db` never leaves `src/db/`.
 * Joins stay off: the adapter's join path uses the relational `where` that
 * Drizzle 1.0 no longer accepts (see luna).
 */
export function authDatabaseAdapter() {
  return drizzleAdapter(db, { provider: 'pg', schema, transaction: true });
}

export async function findUserByEmail(email: string, handle: Db | Tx = db) {
  const [row] = await handle
    .select({ id: user.id, emailVerified: user.emailVerified })
    .from(user)
    .where(eq(user.email, email.toLowerCase()));
  return row;
}

/** Whether the account has a password; an invited account has none until its owner sets one. */
export async function hasPassword(userId: string): Promise<boolean> {
  const [row] = await db
    .select({ id: account.id })
    .from(account)
    .where(and(eq(account.userId, userId), eq(account.providerId, 'credential')));
  return row !== undefined;
}

/** Marks the address confirmed: following a link mailed to it proves it. */
export async function markEmailVerified(userId: string): Promise<void> {
  await db
    .update(user)
    .set({ emailVerified: true, updatedAt: new Date() })
    .where(and(eq(user.id, userId), eq(user.emailVerified, false)));
}

/**
 * Creates the confirmed author account with its password login in one
 * transaction, so a failure never leaves an account nobody can sign in to.
 * `passwordHash` comes from better-auth's own hasher, so sign-in accepts it.
 */
export async function insertAuthor(email: string, username: string | null, passwordHash: string, handle: Db | Tx = db): Promise<void> {
  await handle.transaction(async (tx) => {
    const id = crypto.randomUUID();
    await tx.insert(user).values({ id, email: email.toLowerCase(), name: '', username, emailVerified: true, role: 'author' });
    await tx
      .insert(account)
      .values({ id: crypto.randomUUID(), userId: id, accountId: id, providerId: 'credential', password: passwordHash });
  });
}

/** Makes an existing, confirmed account the author. */
export async function promoteToAuthor(userId: string, handle: Db | Tx = db): Promise<void> {
  await handle.update(user).set({ role: 'author', updatedAt: new Date() }).where(eq(user.id, userId));
}

type AfterAccountDeleted = (tx: Tx, info: { userId: string }) => Promise<void>;

const afterAccountDeletedHooks: AfterAccountDeleted[] = [];

/**
 * Runs `fn` inside the delete transaction of every account deletion, after the
 * user row and everything hanging off it by `on delete cascade` are gone.
 */
export function registerAfterAccountDeleted(fn: AfterAccountDeleted): void {
  afterAccountDeletedHooks.push(fn);
}

/**
 * Deletes an account for good. Sessions, password and every member table go
 * with the user row by `on delete cascade`, so the account is signed out on
 * every device at once. `stillDue` is checked on the row inside the delete, so
 * an account that changed since it was picked (confirmed meanwhile) stays.
 * Opens its own transaction, so the rating-stats lock always comes first;
 * the Profilbild's objects leave the bucket after it commits.
 * Returns whether it deleted the account.
 */
export async function deleteUserAccount(userId: string, stillDue?: SQL): Promise<boolean> {
  const avatars = await db.transaction(async (tx) => {
    // A hook recomputes the Bewertung statistics, so the lock comes before the user row's.
    await lockRatingStats(tx);
    const [deleted] = await tx
      .delete(user)
      .where(and(eq(user.id, userId), stillDue))
      .returning({ avatarImageId: user.avatarImageId });
    if (!deleted) return null;
    for (const hook of afterAccountDeletedHooks) await hook(tx, { userId });
    return deleteImageRows(deleted.avatarImageId ? [deleted.avatarImageId] : [], tx);
  });
  if (!avatars) return false;
  await deleteOrphanedImageObjects(avatars, `deleteUserAccount ${userId}`);
  return true;
}
