import { createFileRoute, Link, redirect, useNavigate } from '@tanstack/react-router';
import { useState } from 'react';
import { AccountPanel, FormNotice } from '@/components/account/AccountPanel';
import { SubmitButton } from '@/components/account/SubmitButton';
import { FormField, FormWithSchema, InputField } from '@/components/ui/tanstack-form';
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

  return (
    <AccountPanel title="Registrieren">
      <p>Mit einem Konto bewertest du Rezepte und führst deine Merkliste und Einkaufsliste.</p>
      <FormWithSchema
        config={{
          schema: registerSchema,
          defaultValues: { email: '', password: '', website: '' },
          onSubmit: async (values) => {
            setFailure(null);
            try {
              await registerMember({ data: values });
            } catch (error) {
              setFailure(error instanceof Error ? error.message : 'Das hat gerade nicht geklappt. Versuch es gleich noch einmal.');
              return;
            }
            await navigate({ to: '/registrieren/bestaetigen', state: { email: values.email } });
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
      <p>
        Schon registriert? <Link to="/anmelden">Melde dich an</Link>
      </p>
    </AccountPanel>
  );
}
