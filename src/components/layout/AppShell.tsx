import type React from 'react';
import styles from './AppShell.module.css';
import { SiteFooter } from './SiteFooter';
import { SiteHeader } from './SiteHeader';
import { SiteNav } from './SiteNav';

/** The page frame every route renders in: header, the navigation at the left (from 48rem), the page itself, footer. */
function AppShell({ children }: { children: React.ReactNode }) {
  return (
    <div className={styles.root}>
      <a
        href="#main-content"
        className="skip-link"
      >
        Zum Inhalt springen
      </a>
      <SiteHeader />
      <div className={styles.body}>
        <div
          className={styles.sidebar}
          data-print="hide"
        >
          <SiteNav />
        </div>
        <main
          id="main-content"
          className={styles.main}
        >
          {children}
        </main>
      </div>
      <SiteFooter />
    </div>
  );
}

export { AppShell };
