import { createFileRoute, Link, Outlet, redirect } from '@tanstack/react-router';
import { buttonVariants } from '@/components/ui/button';
import styles from './_author.module.css';

/**
 * Guard of the author's pages. A visitor is sent to sign in; a signed-in
 * member stays on the URL and sees the 403 page instead of the content.
 */
export const Route = createFileRoute('/_author')({
  beforeLoad: ({ context, location }) => {
    if (!context.session) throw redirect({ to: '/anmelden', search: { redirect: location.href } });
  },
  component: AuthorLayout,
});

function AuthorLayout() {
  const { session } = Route.useRouteContext();
  return session?.user.role === 'author' ? <Outlet /> : <ForbiddenPage />;
}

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
