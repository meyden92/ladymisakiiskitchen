import { createFileRoute, redirect } from '@tanstack/react-router';
import { useState } from 'react';
import { z } from 'zod';
import { AccountPanel, FormNotice } from '@/components/account/AccountPanel';
import { SubmitButton } from '@/components/account/SubmitButton';
import { FormWithSchema, InputField } from '@/components/ui/tanstack-form';
import { safeRedirectPath } from '@/libs/auth/paths';
import { GENERIC_ERROR_MESSAGE } from '@/libs/errors';
import { USERNAME_MAX_LENGTH, USERNAME_MIN_LENGTH } from '@/libs/limits';
import { usernameOnlySchema } from '@/schemas/account-schema';
import { setOwnUsername } from '@/server/fns/account';

/**
 * Where the root route sends a signed-in account without a Benutzername (an
 * accepted Einladung, an account from before Benutzernamen, an author from
 * `auth:create-author`), and where it goes on afterwards.
 */
export const Route = createFileRoute('/benutzername')({
  validateSearch: z.object({ redirect: z.string().optional() }),
  beforeLoad: ({ context, location, search }) => {
    if (!context.session) throw redirect({ to: '/anmelden', search: { redirect: location.href } });
    if (context.session.user.username !== null) throw redirect({ href: safeRedirectPath(search.redirect) });
  },
  head: () => ({ meta: [{ title: 'Benutzername wählen | JulsKitchen' }] }),
  component: ChooseUsernamePage,
});

function ChooseUsernamePage() {
  const search = Route.useSearch();
  const [failure, setFailure] = useState<string | null>(null);

  return (
    <AccountPanel title="Wähl deinen Benutzernamen">
      <p>Unter diesem Namen zeigt die Seite dein Konto. Du kannst ihn später nicht mehr ändern.</p>
      <FormWithSchema
        config={{
          schema: usernameOnlySchema,
          defaultValues: { username: '' },
          onSubmit: async (data) => {
            setFailure(null);
            try {
              await setOwnUsername({ data });
            } catch (error) {
              setFailure(error instanceof Error ? error.message : GENERIC_ERROR_MESSAGE);
              return;
            }
            // A full load, so every route reads the session with its Benutzername.
            window.location.href = safeRedirectPath(search.redirect);
          },
        }}
      >
        <InputField
          name="username"
          label="Benutzername"
          autoComplete="username"
          maxLength={USERNAME_MAX_LENGTH}
          description={`${USERNAME_MIN_LENGTH}–${USERNAME_MAX_LENGTH} Zeichen: Buchstaben, Ziffern, Punkt, Unterstrich, Bindestrich.`}
        />
        {failure && <FormNotice tone="error">{failure}</FormNotice>}
        <SubmitButton>Benutzernamen speichern</SubmitButton>
      </FormWithSchema>
    </AccountPanel>
  );
}
