import { createFileRoute, Link, redirect } from '@tanstack/react-router';
import { useState } from 'react';
import { z } from 'zod';
import { AccountPanel, FormNotice } from '@/components/account/AccountPanel';
import { ResendVerificationForm } from '@/components/account/ResendVerificationForm';
import { SubmitButton } from '@/components/account/SubmitButton';
import { FormWithSchema, InputField } from '@/components/ui/tanstack-form';
import { authClient } from '@/libs/auth/auth-client';
import { authErrorMessage, retryAfterTracker } from '@/libs/auth/auth-errors';
import { signInSchema } from '@/schemas/account-schema';

/** Only a path on this site: an absolute or protocol-relative URL would make the form an open redirect. */
function safeRedirectPath(value: string | undefined): string {
  return value?.startsWith('/') && !value.startsWith('//') ? value : '/';
}

export const Route = createFileRoute('/anmelden')({
  validateSearch: z.object({ redirect: z.string().optional() }),
  beforeLoad: ({ context, search }) => {
    if (context.session) throw redirect({ href: safeRedirectPath(search.redirect) });
  },
  head: () => ({ meta: [{ title: 'Anmelden | JulsKitchen' }] }),
  component: SignInPage,
});

type Outcome = { kind: 'unverified'; email: string } | { kind: 'error'; message: string } | null;

function SignInPage() {
  const search = Route.useSearch();
  const [outcome, setOutcome] = useState<Outcome>(null);

  return (
    <AccountPanel title="Anmelden">
      <FormWithSchema
        config={{
          schema: signInSchema,
          defaultValues: { email: '', password: '' },
          onSubmit: async ({ email, password }) => {
            setOutcome(null);
            const retryAfter = retryAfterTracker();
            const { error } = await authClient.signIn.email({ email, password, fetchOptions: retryAfter.fetchOptions });
            if (!error) {
              // A full load, so every route reads the new session.
              window.location.href = safeRedirectPath(search.redirect);
              return;
            }
            if (error.code === 'EMAIL_NOT_VERIFIED') setOutcome({ kind: 'unverified', email });
            // One message for an unknown address and a wrong password, so the form reveals no accounts.
            else if (error.code === 'INVALID_EMAIL_OR_PASSWORD')
              setOutcome({ kind: 'error', message: 'E-Mail-Adresse oder Passwort stimmen nicht.' });
            else setOutcome({ kind: 'error', message: authErrorMessage(error, retryAfter.seconds()) });
          },
        }}
      >
        <InputField
          name="email"
          label="E-Mail-Adresse"
          type="email"
          autoComplete="email"
        />
        <InputField
          name="password"
          label="Passwort"
          type="password"
          autoComplete="current-password"
        />
        {outcome?.kind === 'error' && <FormNotice tone="error">{outcome.message}</FormNotice>}
        <SubmitButton>Anmelden</SubmitButton>
      </FormWithSchema>

      {outcome?.kind === 'unverified' && (
        <>
          <FormNotice tone="error">Bitte bestätige zuerst deine E-Mail-Adresse. Den Link findest du in unserer Mail.</FormNotice>
          <ResendVerificationForm
            email={outcome.email}
            submitLabel="Mail erneut senden"
          />
        </>
      )}

      <p>
        <Link to="/passwort-vergessen">Passwort vergessen?</Link>
      </p>
      <p>
        Noch kein Konto? <Link to="/registrieren">Registrier dich</Link>
      </p>
    </AccountPanel>
  );
}
