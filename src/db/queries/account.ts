import { and, eq, isNull, sql } from 'drizzle-orm';
import { deleteOrphanedImageObjects } from '@/libs/image-store';
import { db } from '../client';
import { user } from '../schema';
import { deleteImageRows } from './images';

/** Makes `imageId` (or none) the account's Profilbild and deletes the one it had before. */
export async function replaceAvatar(userId: string, imageId: string | null): Promise<void> {
  const replaced = await db.transaction(async (tx) => {
    const [row] = await tx.select({ avatarImageId: user.avatarImageId }).from(user).where(eq(user.id, userId)).for('update');
    await tx.update(user).set({ avatarImageId: imageId, updatedAt: new Date() }).where(eq(user.id, userId));
    return deleteImageRows(row?.avatarImageId ? [row.avatarImageId] : [], tx);
  });
  await deleteOrphanedImageObjects(replaced, 'replaceAvatar');
}

/** Whether another account uses `username`, compared case-insensitively like the unique index. */
export async function isUsernameTaken(username: string): Promise<boolean> {
  const [row] = await db.select({ id: user.id }).from(user).where(sql`lower(${user.username}) = lower(${username})`);
  return row !== undefined;
}

/**
 * Gives the account its Benutzername unless it has one: it is set once and
 * never changed. Returns whether it was set.
 */
export async function setUsernameOnce(userId: string, username: string): Promise<boolean> {
  const updated = await db
    .update(user)
    .set({ username, updatedAt: new Date() })
    .where(and(eq(user.id, userId), isNull(user.username)))
    .returning({ id: user.id });
  return updated.length > 0;
}

/** Sets the account's Status; null clears it. */
export async function setStatus(userId: string, status: string | null): Promise<void> {
  await db.update(user).set({ status, updatedAt: new Date() }).where(eq(user.id, userId));
}
