import { createFileRoute, Link } from '@tanstack/react-router';
import { useState } from 'react';
import { z } from 'zod';
import { AccountPanel, FormNotice } from '@/components/account/AccountPanel';
import { SubmitButton } from '@/components/account/SubmitButton';
import { buttonVariants } from '@/components/ui/button';
import { FormWithSchema, InputField } from '@/components/ui/tanstack-form';
import { authClient } from '@/libs/auth/auth-client';
import { authErrorMessage } from '@/libs/auth/auth-errors';
import { resetPasswordSchema } from '@/schemas/account-schema';

/**
 * Where the reset link lands (`RESET_PASSWORD_PATH`): better-auth checks the
 * token and redirects here with `?token=`, or with `?error=` once the link is
 * used or expired.
 */
export const Route = createFileRoute('/passwort-zuruecksetzen')({
  validateSearch: z.object({ token: z.string().optional(), error: z.string().optional() }),
  head: () => ({ meta: [{ title: 'Neues Passwort | JulsKitchen' }] }),
  component: ResetPasswordPage,
});

type State = 'form' | 'invalid' | 'done';

function ResetPasswordPage() {
  const { token, error } = Route.useSearch();
  const [state, setState] = useState<State>(token && !error ? 'form' : 'invalid');
  const [failure, setFailure] = useState<string | null>(null);

  switch (state) {
    case 'invalid':
      return (
        <AccountPanel title="Dieser Link ist abgelaufen oder ungültig">
          <p>Ein Link zum Zurücksetzen gilt eine Stunde und funktioniert nur einmal. Fordere einfach einen neuen an.</p>
          <Link
            to="/passwort-vergessen"
            className={buttonVariants()}
          >
            Neuen Link anfordern
          </Link>
        </AccountPanel>
      );
    case 'done':
      return (
        <AccountPanel title="Dein Passwort ist geändert">
          <p>Du kannst dich jetzt mit deinem neuen Passwort anmelden.</p>
          <Link
            to="/anmelden"
            className={buttonVariants()}
          >
            Zur Anmeldung
          </Link>
        </AccountPanel>
      );
    case 'form':
      return (
        <AccountPanel title="Neues Passwort festlegen">
          <FormWithSchema
            config={{
              schema: resetPasswordSchema,
              defaultValues: { password: '' },
              onSubmit: async ({ password }) => {
                setFailure(null);
                const result = await authClient.resetPassword({ newPassword: password, token });
                if (!result.error) setState('done');
                else if (result.error.code === 'INVALID_TOKEN') setState('invalid');
                else setFailure(authErrorMessage(result.error));
              },
            }}
          >
            <InputField
              name="password"
              label="Neues Passwort"
              type="password"
              autoComplete="new-password"
              description="Mindestens 10 Zeichen."
            />
            {failure && <FormNotice tone="error">{failure}</FormNotice>}
            <SubmitButton>Passwort speichern</SubmitButton>
          </FormWithSchema>
        </AccountPanel>
      );
    default: {
      const unhandled: never = state;
      throw new Error(`Unhandled reset state: ${unhandled}`);
    }
  }
}
