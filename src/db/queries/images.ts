import { inArray } from 'drizzle-orm';
import { type Db, db, type Tx } from '../client';
import { image } from '../schema';

export type StoredImage = typeof image.$inferSelect;

export async function insertImage(row: Omit<StoredImage, 'createdAt'>, handle: Db | Tx = db): Promise<void> {
  await handle.insert(image).values(row);
}

/** Deletes the rows and returns them, so the caller can remove their objects after the transaction. */
export async function deleteImageRows(ids: string[], handle: Db | Tx = db): Promise<StoredImage[]> {
  if (ids.length === 0) return [];
  return handle.delete(image).where(inArray(image.id, ids)).returning();
}
