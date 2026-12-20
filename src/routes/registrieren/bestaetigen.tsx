import { createFileRoute, useRouterState } from '@tanstack/react-router';
import { AccountPanel } from '@/components/account/AccountPanel';
import { ResendVerificationForm } from '@/components/account/ResendVerificationForm';

export const Route = createFileRoute('/registrieren/bestaetigen')({
  head: () => ({ meta: [{ title: 'Schau in dein Postfach | JulsKitchen' }] }),
  component: CheckInboxPage,
});

function CheckInboxPage() {
  // Handed over by the registration form in history state, so the address never lands in a URL.
  const email = useRouterState({ select: (state) => state.location.state.email });

  return (
    <AccountPanel title="Schau in dein Postfach">
      <p>
        Wir haben dir eine Mail mit einem Bestätigungslink geschickt. Klick auf den Link, dann ist dein Konto startklar und du bist
        angemeldet. Der Link gilt 24 Stunden.
      </p>
      <p>Keine Mail bekommen? Schau auch im Spam-Ordner nach oder lass sie dir noch einmal schicken.</p>
      <ResendVerificationForm
        email={email}
        submitLabel="Mail erneut senden"
      />
    </AccountPanel>
  );
}
