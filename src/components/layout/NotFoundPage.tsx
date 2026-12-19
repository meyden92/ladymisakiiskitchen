import { Link } from '@tanstack/react-router';
import { buttonVariants } from '@/components/ui/button';
import styles from './NotFoundPage.module.css';

/** The German 404 page, for unknown routes and for routes whose loader throws `notFound()`. */
export function NotFoundPage() {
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
