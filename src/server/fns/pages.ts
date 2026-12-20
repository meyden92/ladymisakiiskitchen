import { createServerFn } from '@tanstack/react-start';
import { findPage, listPageEntries, updatePage } from '@/db/queries/pages';
import { UserFacingError } from '@/libs/errors';
import { renderMarkdown } from '@/libs/markdown';
import { pageSlugOnlySchema, previewPageSchema, savePageSchema } from '@/schemas/page-schema';
import { appMiddleware } from '@/server/server-fn';

/** A page as its public route shows it; null before the first `db:seed`. */
export const getPage = createServerFn({ method: 'GET' })
  .middleware(appMiddleware({ auth: 'none' }))
  .validator(pageSlugOnlySchema)
  .handler(async ({ data }): Promise<{ title: string; html: string; updatedAt: Date } | null> => {
    const page = await findPage(data.slug);
    return page ? { title: page.title, html: renderMarkdown(page.bodyMarkdown), updatedAt: page.updatedAt } : null;
  });

/** Every page, for the author's list. */
export const listPages = createServerFn({ method: 'GET' })
  .middleware(appMiddleware({ auth: 'author' }))
  .handler(() => listPageEntries());

/** A page's Markdown, for the editor. */
export const getPageForEditing = createServerFn({ method: 'GET' })
  .middleware(appMiddleware({ auth: 'author' }))
  .validator(pageSlugOnlySchema)
  .handler(async ({ data }) => {
    const page = await findPage(data.slug);
    if (!page) throw new UserFacingError('Diese Seite gibt es noch nicht.', 404);
    return { slug: page.slug, title: page.title, bodyMarkdown: page.bodyMarkdown };
  });

export const savePage = createServerFn({ method: 'POST' })
  .middleware(appMiddleware({ auth: 'author' }))
  .validator(savePageSchema)
  .handler(({ data }) => updatePage(data));

/** The editor's „Vorschau“: the HTML the public page would show. */
export const previewPage = createServerFn({ method: 'POST' })
  .middleware(appMiddleware({ auth: 'author' }))
  .validator(previewPageSchema)
  .handler(({ data }) => ({ html: renderMarkdown(data.bodyMarkdown) }));
