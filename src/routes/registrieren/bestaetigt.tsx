import { createFileRoute, Link } from '@tanstack/react-router';
import { z } from 'zod';
import { AccountPanel } from '@/components/account/AccountPanel';
import { ResendVerificationForm } from '@/components/account/ResendVerificationForm';
import { buttonVariants } from '@/components/ui/button';

/**
 * Where every confirmation link lands (`VERIFIED_CALLBACK_PATH`). better-auth
 * signs the visitor in on the first click and redirects here; on a broken or
 * expired token it adds `?error=`. A used link redirects here without either:
 * the account is confirmed already, but this click signed no one in.
 */
export const Route = createFileRoute('/registrieren/bestaetigt')({
  validateSearch: z.object({ error: z.string().optional() }),
  head: () => ({ meta: [{ title: 'E-Mail-Adresse bestätigen | JulsKitchen' }] }),
  component: VerifiedPage,
});

function VerifiedPage() {
  const { error } = Route.useSearch();
  const { session } = Route.useRouteContext();

  if (error) {
    return (
      <AccountPanel title="Dieser Link ist abgelaufen oder ungültig">
        <p>Bestätigungslinks gelten 24 Stunden. Gib deine E-Mail-Adresse ein, dann schicken wir dir einen neuen.</p>
        <ResendVerificationForm submitLabel="Neue Mail anfordern" />
      </AccountPanel>
    );
  }

  if (session) {
    return (
      <AccountPanel title="Deine E-Mail-Adresse ist bestätigt">
        <p>Schön, dass du da bist! Du bist jetzt angemeldet und kannst loslegen.</p>
        <Link
          to="/"
          className={buttonVariants()}
        >
          Zu den Rezepten
        </Link>
      </AccountPanel>
    );
  }

  return (
    <AccountPanel title="Dieser Link wurde schon benutzt">
      <p>Deine E-Mail-Adresse ist bereits bestätigt. Melde dich einfach mit deinem Passwort an.</p>
      <Link
        to="/anmelden"
        className={buttonVariants()}
      >
        Zur Anmeldung
      </Link>
    </AccountPanel>
  );
}
