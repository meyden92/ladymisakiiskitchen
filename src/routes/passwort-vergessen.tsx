import { createFileRoute } from '@tanstack/react-router';
import { useState } from 'react';
import { AccountPanel, FormNotice } from '@/components/account/AccountPanel';
import { SubmitButton } from '@/components/account/SubmitButton';
import { FormWithSchema, InputField } from '@/components/ui/tanstack-form';
import { emailOnlySchema } from '@/schemas/account-schema';
import { requestPasswordReset } from '@/server/fns/account';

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
            try {
              await requestPasswordReset({ data: { email } });
            } catch (error) {
              setOutcome({
                tone: 'error',
                message: error instanceof Error ? error.message : 'Das hat gerade nicht geklappt. Versuch es gleich noch einmal.',
              });
              return;
            }
            // The same answer whether or not the address has an account.
            setOutcome({
              tone: 'success',
              message: 'Wenn es zu dieser Adresse ein Konto gibt, haben wir dir eine Mail mit einem Link geschickt.',
            });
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
