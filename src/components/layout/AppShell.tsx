import type React from 'react';
import styles from './AppShell.module.css';
import { SiteFooter } from './SiteFooter';
import { SiteHeader } from './SiteHeader';

/** The page frame every route renders in: header, the page itself, footer. */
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
      <main
        id="main-content"
        className={styles.main}
      >
        {children}
      </main>
      <SiteFooter />
    </div>
  );
}

export { AppShell };
