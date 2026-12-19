import { createFileRoute } from '@tanstack/react-router';
import { useState } from 'react';
import { AccountPanel, FormNotice } from '@/components/account/AccountPanel';
import { SubmitButton } from '@/components/account/SubmitButton';
import { FormWithSchema, InputField } from '@/components/ui/tanstack-form';
import { authClient } from '@/libs/auth/auth-client';
import { authErrorMessage, retryAfterTracker } from '@/libs/auth/auth-errors';
import { RESET_PASSWORD_PATH } from '@/libs/auth/paths';
import { emailOnlySchema } from '@/schemas/account-schema';

export const Route = createFileRoute('/passwort-vergessen')({
  head: () => ({ meta: [{ title: 'Passwort vergessen | JulsKitchen' }] }),
  component: ForgotPasswordPage,
});

type Outcome = { tone: 'error' | 'success'; message: string } | null;

function ForgotPasswordPage() {
  const [outcome, setOutcome] = useState<Outcome>(null);

  return (
    <AccountPanel title="Passwort vergessen">
      <p>Gib die E-Mail-Adresse deines Kontos ein. Wir schicken dir einen Link, mit dem du ein neues Passwort festlegst.</p>
      <FormWithSchema
        config={{
          schema: emailOnlySchema,
          defaultValues: { email: '' },
          onSubmit: async ({ email }) => {
            const retryAfter = retryAfterTracker();
            const { error } = await authClient.requestPasswordReset({
              email,
              redirectTo: RESET_PASSWORD_PATH,
              fetchOptions: retryAfter.fetchOptions,
            });
            // The same answer whether or not the address has an account.
            setOutcome(
              error
                ? { tone: 'error', message: authErrorMessage(error, retryAfter.seconds()) }
                : {
                    tone: 'success',
                    message: 'Wenn es zu dieser Adresse ein Konto gibt, haben wir dir eine Mail mit einem Link geschickt.',
                  },
            );
          },
        }}
      >
        <InputField
          name="email"
          label="E-Mail-Adresse"
          type="email"
          autoComplete="email"
        />
        {outcome && <FormNotice tone={outcome.tone}>{outcome.message}</FormNotice>}
        <SubmitButton>Link anfordern</SubmitButton>
      </FormWithSchema>
    </AccountPanel>
  );
}
