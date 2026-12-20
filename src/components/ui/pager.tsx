import type { ReactNode } from 'react';
import { buttonVariants } from './button';
import styles from './pager.module.css';

/**
 * „Zurück“, „Seite x von y“ and „Weiter“ under a paged list; nothing when
 * there is only one page. `link` renders the router link to `target` with the
 * given class and label, so each list keeps its own typed search.
 */
export function Pager({
  page,
  pageCount,
  link,
}: {
  page: number;
  pageCount: number;
  link: (target: number, props: { className: string; children: string }) => ReactNode;
}) {
  if (pageCount <= 1) return null;
  const className = buttonVariants({ variant: 'outline', className: styles.link });
  return (
    <nav
      aria-label="Seiten"
      className={styles.root}
    >
      {page > 1 ? link(page - 1, { className, children: 'Zurück' }) : <span />}
      <span className={styles.status}>
        Seite {page} von {pageCount}
      </span>
      {page < pageCount ? link(page + 1, { className, children: 'Weiter' }) : <span />}
    </nav>
  );
}
