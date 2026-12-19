import { createFileRoute, Link, notFound } from '@tanstack/react-router';
import { buttonVariants } from '@/components/ui/button';
import styles from './$.module.css';

// The catch-all throws notFound() instead of rendering the page as its component,
// so the server answers 404 rather than 200 for a URL no route matches.
export const Route = createFileRoute('/$')({
  loader: () => {
    throw notFound();
  },
  head: () => ({ meta: [{ title: 'Seite nicht gefunden | JulsKitchen' }] }),
  notFoundComponent: NotFoundPage,
});

function NotFoundPage() {
  return (
    <div className={styles.root}>
      <h1>Seite nicht gefunden</h1>
      <p className={styles.message}>Diese Seite gibt es nicht. Vielleicht hat sich ein Tippfehler in die Adresse geschlichen?</p>
      <Link
        to="/"
        className={buttonVariants({ variant: 'secondary' })}
      >
        Zur Startseite
      </Link>
    </div>
  );
}
