import { createFileRoute, Link, redirect, useNavigate } from '@tanstack/react-router';
import { useState } from 'react';
import { AccountPanel, FormNotice } from '@/components/account/AccountPanel';
import { ResendVerificationForm } from '@/components/account/ResendVerificationForm';
import { SubmitButton } from '@/components/account/SubmitButton';
import { FormField, FormWithSchema, InputField } from '@/components/ui/tanstack-form';
import { USERNAME_MAX_LENGTH, USERNAME_MIN_LENGTH } from '@/libs/limits';
import { registerSchema } from '@/schemas/account-schema';
import { registerMember } from '@/server/fns/account';
import styles from './index.module.css';

export const Route = createFileRoute('/registrieren/')({
  beforeLoad: ({ context }) => {
    if (context.session) throw redirect({ to: '/' });
  },
  head: () => ({ meta: [{ title: 'Registrieren | JulsKitchen' }] }),
  component: RegisterPage,
});

function RegisterPage() {
  const navigate = useNavigate();
  const [failure, setFailure] = useState<string | null>(null);
  const [unsentMail, setUnsentMail] = useState<{ email: string; message: string } | null>(null);

  return (
    <AccountPanel title="Registrieren">
      <p>Mit einem Konto bewertest du Rezepte und führst deine Merkliste und Einkaufsliste.</p>
      <FormWithSchema
        config={{
          schema: registerSchema,
          defaultValues: { email: '', username: '', password: '', website: '' },
          onSubmit: async (values) => {
            setFailure(null);
            setUnsentMail(null);
            let result: Awaited<ReturnType<typeof registerMember>>;
            try {
              result = await registerMember({ data: values });
            } catch (error) {
              setFailure(error instanceof Error ? error.message : 'Das hat gerade nicht geklappt. Versuch es gleich noch einmal.');
              return;
            }
            switch (result.mail) {
              case 'sent':
                await navigate({ to: '/registrieren/bestaetigen', state: { email: values.email } });
                return;
              case 'failed':
                setUnsentMail({ email: values.email, message: result.message });
                return;
              default: {
                const unhandled: never = result;
                throw new Error(`Unhandled registration result: ${JSON.stringify(unhandled)}`);
              }
            }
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
          name="username"
          label="Benutzername"
          autoComplete="username"
          maxLength={USERNAME_MAX_LENGTH}
          description={`So zeigt die Seite dein Konto; später nicht änderbar. ${USERNAME_MIN_LENGTH}–${USERNAME_MAX_LENGTH} Zeichen: Buchstaben, Ziffern, Punkt, Unterstrich, Bindestrich.`}
        />
        <InputField
          name="password"
          label="Passwort"
          type="password"
          autoComplete="new-password"
          description="Mindestens 10 Zeichen."
        />
        {/* The honeypot: off-screen and out of the tab order, so only a bot fills it. */}
        <div
          className={styles.honeypot}
          aria-hidden
        >
          <FormField
            name="website"
            renderFieldAction={({ value, onChange }) => (
              <input
                name="website"
                type="text"
                tabIndex={-1}
                autoComplete="off"
                value={value ?? ''}
                onChange={(e) => onChange(e.target.value)}
              />
            )}
          />
        </div>
        {failure && <FormNotice tone="error">{failure}</FormNotice>}
        <SubmitButton>Konto anlegen</SubmitButton>
      </FormWithSchema>
      {unsentMail && (
        <>
          <FormNotice tone="error">{unsentMail.message}</FormNotice>
          <ResendVerificationForm
            email={unsentMail.email}
            submitLabel="Mail erneut senden"
          />
        </>
      )}
      <p>
        Schon registriert? <Link to="/anmelden">Melde dich an</Link>
      </p>
    </AccountPanel>
  );
}
