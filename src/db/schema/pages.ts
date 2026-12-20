import { sql } from 'drizzle-orm';
import { check, pgTable, text, timestamp } from 'drizzle-orm/pg-core';
import { PAGE_SLUGS, type PageSlug } from '../../schemas/page-schema';
import { literalList } from './catalog';

/** „Über mich“, Impressum and Datenschutz: Markdown the author writes, rendered on their public routes. */
export const page = pgTable(
  'page',
  {
    slug: text('slug').$type<PageSlug>().primaryKey(),
    title: text('title').notNull(),
    bodyMarkdown: text('body_markdown').notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [check('page_slug_check', sql`${t.slug} in (${literalList(PAGE_SLUGS)})`)],
);
