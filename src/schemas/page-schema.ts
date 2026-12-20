import { z } from 'zod';

/** The three pages the author writes herself; each has a public route of the same name. */
export const PAGE_SLUGS = ['ueber-mich', 'impressum', 'datenschutz'] as const;
export type PageSlug = (typeof PAGE_SLUGS)[number];

export const PAGE_BODY_MAX_LENGTH = 50_000;

export const pageSlugSchema = z.enum(PAGE_SLUGS);

export const pageSlugOnlySchema = z.object({ slug: pageSlugSchema });

const bodyMarkdownSchema = z
  .string()
  .max(PAGE_BODY_MAX_LENGTH, `Der Text darf höchstens ${PAGE_BODY_MAX_LENGTH.toLocaleString('de-DE')} Zeichen haben.`);

/** What the page editor saves. */
export const savePageSchema = z.object({
  slug: pageSlugSchema,
  title: z.string().trim().min(1, 'Bitte gib einen Titel ein.').max(100, 'Der Titel darf höchstens 100 Zeichen haben.'),
  bodyMarkdown: bodyMarkdownSchema,
});

export const previewPageSchema = z.object({ bodyMarkdown: bodyMarkdownSchema });
