import { queryOptions, useSuspenseQuery } from '@tanstack/react-query';
import { createFileRoute, Link } from '@tanstack/react-router';
import { queryKeys } from '@/libs/query-keys';
import { listPages } from '@/server/fns/pages';
import styles from '../verwaltung.module.css';

const pagesQuery = queryOptions({ queryKey: queryKeys.pages.all, queryFn: () => listPages() });

const changedAt = new Intl.DateTimeFormat('de-DE', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Europe/Berlin' });

export const Route = createFileRoute('/_author/verwaltung/seiten/')({
  loader: ({ context }) => context.queryClient.ensureQueryData(pagesQuery),
  head: () => ({ meta: [{ title: 'Seiten | Verwaltung | JulsKitchen' }] }),
  component: PagesPage,
});

function PagesPage() {
  const { data } = useSuspenseQuery(pagesQuery);

  return (
    <div className={styles.page}>
      <h1 className={styles.title}>Seiten</h1>
      {data.length === 0 ? (
        <p className={styles.muted}>Noch keine Seiten.</p>
      ) : (
        <ul className={styles.entries}>
          {data.map((page) => (
            <li
              key={page.slug}
              className={styles.entry}
            >
              <Link
                to="/verwaltung/seiten/$slug"
                params={{ slug: page.slug }}
                className={styles.entryName}
              >
                {page.title}
              </Link>
              <span className={styles.muted}>Geändert {changedAt.format(page.updatedAt)}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
