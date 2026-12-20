import { createFileRoute } from '@tanstack/react-router';
import { useState } from 'react';
import { FormNotice } from '@/components/account/AccountPanel';
import { SubmitButton } from '@/components/account/SubmitButton';
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import { FormWithSchema, InputField } from '@/components/ui/tanstack-form';
import { useHydrated } from '@/hooks/use-hydrated';
import { authClient } from '@/libs/auth/auth-client';
import { authErrorMessage } from '@/libs/auth/auth-errors';
import { changePasswordSchema, deleteAccountSchema } from '@/schemas/account-schema';
import { deleteOwnAccount } from '@/server/fns/account';
import styles from './konto.module.css';

export const Route = createFileRoute('/_member/konto')({
  head: () => ({ meta: [{ title: 'Mein Konto | JulsKitchen' }] }),
  component: AccountPage,
});

function AccountPage() {
  const { session } = Route.useRouteContext();

  return (
    <div className={styles.root}>
      <h1 className={styles.title}>Mein Konto</h1>
      <p>
        Angemeldet als <strong>{session?.user.email}</strong>
      </p>
      <ChangePasswordSection />
      <SignOutSection />
      <DeleteAccountSection />
    </div>
  );
}

type Outcome = { tone: 'error' | 'success'; message: string } | null;

function ChangePasswordSection() {
  const [outcome, setOutcome] = useState<Outcome>(null);

  return (
    <section className={styles.section}>
      <h2>Passwort ändern</h2>
      <FormWithSchema
        config={{
          schema: changePasswordSchema,
          defaultValues: { currentPassword: '', newPassword: '' },
          onSubmit: async ({ currentPassword, newPassword }) => {
            const { error } = await authClient.changePassword({ currentPassword, newPassword, revokeOtherSessions: true });
            if (!error) setOutcome({ tone: 'success', message: 'Dein Passwort ist geändert.' });
            else if (error.code === 'INVALID_PASSWORD') setOutcome({ tone: 'error', message: 'Dein aktuelles Passwort stimmt nicht.' });
            else setOutcome({ tone: 'error', message: authErrorMessage(error) });
          },
        }}
      >
        <InputField
          name="currentPassword"
          label="Aktuelles Passwort"
          type="password"
          autoComplete="current-password"
        />
        <InputField
          name="newPassword"
          label="Neues Passwort"
          type="password"
          autoComplete="new-password"
          description="Mindestens 10 Zeichen."
        />
        {outcome && <FormNotice tone={outcome.tone}>{outcome.message}</FormNotice>}
        <SubmitButton>Passwort ändern</SubmitButton>
      </FormWithSchema>
    </section>
  );
}

function SignOutSection() {
  const hydrated = useHydrated();

  return (
    <section className={styles.section}>
      <h2>Abmelden</h2>
      <p>Du wirst auf diesem Gerät abgemeldet.</p>
      <div>
        <Button
          variant="secondary"
          disabled={!hydrated}
          onClick={async () => {
            await authClient.signOut();
            window.location.href = '/';
          }}
        >
          Abmelden
        </Button>
      </div>
    </section>
  );
}

function DeleteAccountSection() {
  const [failure, setFailure] = useState<string | null>(null);

  return (
    <section className={styles.section}>
      <h2>Konto löschen</h2>
      <p>Dein Konto wird mit allen Bewertungen, deiner Merkliste, deinen Notizen und deiner Einkaufsliste endgültig gelöscht.</p>
      <AlertDialog>
        <div>
          <AlertDialogTrigger render={<Button variant="destructive" />}>Konto löschen</AlertDialogTrigger>
        </div>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Konto endgültig löschen?</AlertDialogTitle>
            <AlertDialogDescription>
              Das lässt sich nicht rückgängig machen. Bestätige mit deinem Passwort, dass du es wirklich bist.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <FormWithSchema
            config={{
              schema: deleteAccountSchema,
              defaultValues: { password: '' },
              onSubmit: async ({ password }) => {
                setFailure(null);
                try {
                  await deleteOwnAccount({ data: { password } });
                } catch (error) {
                  setFailure(error instanceof Error ? error.message : 'Das hat gerade nicht geklappt. Versuch es gleich noch einmal.');
                  return;
                }
                window.location.href = '/';
              },
            }}
          >
            <InputField
              name="password"
              label="Passwort"
              type="password"
              autoComplete="current-password"
            />
            {failure && <FormNotice tone="error">{failure}</FormNotice>}
            <AlertDialogFooter>
              <AlertDialogCancel>Abbrechen</AlertDialogCancel>
              <SubmitButton variant="destructive">Endgültig löschen</SubmitButton>
            </AlertDialogFooter>
          </FormWithSchema>
        </AlertDialogContent>
      </AlertDialog>
    </section>
  );
}
