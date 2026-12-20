import { createFileRoute, Link } from '@tanstack/react-router';
import { buttonVariants } from '@/components/ui/button';
import styles from './kein-zutritt.module.css';

/** The 403 page: where the `_author` guard sends a signed-in member. */
export const Route = createFileRoute('/kein-zutritt')({
  head: () => ({ meta: [{ title: 'Kein Zutritt | JulsKitchen' }] }),
  component: ForbiddenPage,
});

function ForbiddenPage() {
  return (
    <div className={styles.forbidden}>
      <h1>Kein Zutritt</h1>
      <p className={styles.message}>Diesen Bereich darf nur Jul sehen. Für dein Konto ist er leider gesperrt.</p>
      <Link
        to="/"
        className={buttonVariants({ variant: 'secondary' })}
      >
        Zur Startseite
      </Link>
    </div>
  );
}
