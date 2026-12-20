import { eq } from 'drizzle-orm';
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

/** Sets the account's Status; null clears it. */
export async function setStatus(userId: string, status: string | null): Promise<void> {
  await db.update(user).set({ status, updatedAt: new Date() }).where(eq(user.id, userId));
}
