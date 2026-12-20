import { asc, eq } from 'drizzle-orm';
import { UserFacingError } from '@/libs/errors';
import type { PageSlug } from '@/schemas/page-schema';
import { type Db, db, type Tx } from '../client';
import { page } from '../schema';

export type PageRecord = { slug: PageSlug; title: string; bodyMarkdown: string; updatedAt: Date };

export async function findPage(slug: PageSlug, handle: Db | Tx = db): Promise<PageRecord | undefined> {
  const [row] = await handle.select().from(page).where(eq(page.slug, slug));
  return row;
}

/** Every page, for the author's list. */
export async function listPageEntries(): Promise<{ slug: PageSlug; title: string; updatedAt: Date }[]> {
  return db.select({ slug: page.slug, title: page.title, updatedAt: page.updatedAt }).from(page).orderBy(asc(page.title));
}

export async function updatePage(input: { slug: PageSlug; title: string; bodyMarkdown: string }, handle: Db | Tx = db): Promise<void> {
  const [row] = await handle
    .update(page)
    .set({ title: input.title, bodyMarkdown: input.bodyMarkdown, updatedAt: new Date() })
    .where(eq(page.slug, input.slug))
    .returning({ slug: page.slug });
  // Only before the first `db:seed`, which creates the pages.
  if (!row) throw new UserFacingError('Diese Seite gibt es noch nicht.', 404);
}
