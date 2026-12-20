import { useSuspenseQuery } from '@tanstack/react-query';
import type { PageSlug } from '@/schemas/page-schema';
import styles from './PageView.module.css';
import { pageQuery } from './page-queries';

/** A public page: its title and rendered Markdown. Its route's loader (`loadPage`) has fetched it. */
export function PublicPage({ slug }: { slug: PageSlug }) {
  const { data } = useSuspenseQuery(pageQuery(slug));
  // `loadPage` answered 404 without a page.
  if (!data) return null;
  return (
    <article className={styles.root}>
      <h1 className={styles.title}>{data.title}</h1>
      <MarkdownBody html={data.html} />
    </article>
  );
}

/** Sanitised HTML from `renderMarkdown`, styled for reading; also the editor's „Vorschau“. */
export function MarkdownBody({ html }: { html: string }) {
  return (
    <div
      className={styles.body}
      // biome-ignore lint/security/noDangerouslySetInnerHtml: `renderMarkdown` keeps only an allowlist of tags, no raw HTML.
      dangerouslySetInnerHTML={{ __html: html }}
    />
  );
}
