import { createFileRoute, Link, Outlet, redirect } from '@tanstack/react-router';
import styles from './_author.module.css';

/**
 * Guard of the author's pages. A visitor is sent to sign in, a member to the
 * 403 page, both before any child loader runs.
 */
export const Route = createFileRoute('/_author')({
  beforeLoad: ({ context, location }) => {
    if (!context.session) throw redirect({ to: '/anmelden', search: { redirect: location.href } });
    if (context.session.user.role !== 'author') throw redirect({ to: '/kein-zutritt' });
  },
  component: AuthorLayout,
});

const AUTHOR_NAV = [
  { to: '/verwaltung', label: 'Rezepte', exact: true },
  { to: '/verwaltung/zutaten', label: 'Zutaten', exact: false },
  { to: '/verwaltung/kategorien', label: 'Kategorien', exact: false },
  { to: '/verwaltung/tags', label: 'Tags', exact: false },
  { to: '/verwaltung/mitglieder', label: 'Mitglieder', exact: false },
  { to: '/verwaltung/seiten', label: 'Seiten', exact: false },
] as const;

function AuthorLayout() {
  return (
    <div className={styles.root}>
      <nav
        aria-label="Verwaltung"
        className={styles.nav}
      >
        {AUTHOR_NAV.map(({ to, label, exact }) => (
          <Link
            key={to}
            to={to}
            activeOptions={{ exact }}
            className={styles.link}
          >
            {label}
          </Link>
        ))}
      </nav>
      <Outlet />
    </div>
  );
}
