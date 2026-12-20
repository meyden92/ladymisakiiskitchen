import { useState } from 'react';
import { FormWithSchema, InputField } from '@/components/ui/tanstack-form';
import { authClient } from '@/libs/auth/auth-client';
import { authErrorMessage, retryAfterTracker } from '@/libs/auth/auth-errors';
import { VERIFIED_CALLBACK_PATH } from '@/libs/auth/paths';
import { emailOnlySchema } from '@/schemas/account-schema';
import { FormNotice } from './AccountPanel';
import { SubmitButton } from './SubmitButton';

type Outcome = { tone: 'error' | 'success'; message: string } | null;

/**
 * Asks for a new confirmation mail. better-auth answers the same for unknown
 * and already confirmed addresses, so the form reveals nothing either.
 */
export function ResendVerificationForm({ email = '', submitLabel }: { email?: string; submitLabel: string }) {
  const [outcome, setOutcome] = useState<Outcome>(null);

  return (
    <FormWithSchema
      config={{
        schema: emailOnlySchema,
        defaultValues: { email },
        onSubmit: async (values) => {
          const retryAfter = retryAfterTracker();
          const { error } = await authClient.sendVerificationEmail({
            email: values.email,
            callbackURL: VERIFIED_CALLBACK_PATH,
            fetchOptions: retryAfter.fetchOptions,
          });
          setOutcome(
            error
              ? { tone: 'error', message: authErrorMessage(error, retryAfter.seconds()) }
              : { tone: 'success', message: 'Wir haben dir eine neue Mail geschickt.' },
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
      <SubmitButton>{submitLabel}</SubmitButton>
    </FormWithSchema>
  );
}
