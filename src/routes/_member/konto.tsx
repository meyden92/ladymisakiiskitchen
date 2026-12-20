import { useQueryClient } from '@tanstack/react-query';
import { createFileRoute, useRouter } from '@tanstack/react-router';
import { useState } from 'react';
import { FormNotice } from '@/components/account/AccountPanel';
import { Avatar } from '@/components/account/Avatar';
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
import { SquareImagePicker } from '@/components/ui/SquareImagePicker';
import { FormWithSchema, InputField } from '@/components/ui/tanstack-form';
import { useHydrated } from '@/hooks/use-hydrated';
import { authClient } from '@/libs/auth/auth-client';
import { authErrorMessage } from '@/libs/auth/auth-errors';
import { GENERIC_ERROR_MESSAGE } from '@/libs/errors';
import { STATUS_MAX_LENGTH } from '@/libs/limits';
import { queryKeys } from '@/libs/query-keys';
import { changePasswordSchema, deleteAccountSchema, statusSchema } from '@/schemas/account-schema';
import { deleteOwnAccount, removeOwnAvatar, setOwnStatus } from '@/server/fns/account';
import styles from './konto.module.css';

export const Route = createFileRoute('/_member/konto')({
  head: () => ({ meta: [{ title: 'Mein Konto | JulsKitchen' }] }),
  component: AccountPage,
});

function AccountPage() {
  const { session } = Route.useRouteContext();
  // The layout route lets only a signed-in account in.
  if (!session) return null;
  const { user } = session;

  return (
    <div className={styles.root}>
      <h1 className={styles.title}>Mein Konto</h1>
      <div className={styles.identity}>
        <Avatar
          imageId={user.avatarImageId}
          name={user.username ?? user.email}
          size="xl"
        />
        <div className={styles.identityText}>
          <p>
            Angemeldet als <strong>{user.username}</strong>
          </p>
          <p className={styles.status}>{user.email}</p>
          {user.status && <p className={styles.status}>{user.status}</p>}
        </div>
      </div>
      <AvatarSection hasAvatar={user.avatarImageId !== null} />
      <StatusSection
        key={user.status}
        status={user.status ?? ''}
      />
      <ChangePasswordSection />
      <SignOutSection />
      <DeleteAccountSection />
    </div>
  );
}

type Outcome = { tone: 'error' | 'success'; message: string } | null;

/**
 * Reloads the session, so the header and this page show the changed Profilbild
 * or Status. The cached query is dropped, not refetched: hydrated from the
 * server it holds no `queryFn`, so the root's `beforeLoad` has to fetch it anew.
 */
function useRefreshSession() {
  const queryClient = useQueryClient();
  const router = useRouter();
  return async () => {
    queryClient.removeQueries({ queryKey: queryKeys.session });
    await router.invalidate();
  };
}

function AvatarSection({ hasAvatar }: { hasAvatar: boolean }) {
  const refreshSession = useRefreshSession();
  return (
    <section className={styles.section}>
      <h2>Profilbild</h2>
      <p>Ein JPG-, PNG- oder WebP-Bild bis 20 MB; es wird quadratisch um die Mitte zugeschnitten.</p>
      <SquareImagePicker
        hasImage={hasAvatar}
        uploadUrl="/api/upload/avatar"
        onRemove={() => removeOwnAvatar()}
        onChange={refreshSession}
      />
    </section>
  );
}

function StatusSection({ status }: { status: string }) {
  const refreshSession = useRefreshSession();
  const [failure, setFailure] = useState<string | null>(null);

  const save = async (data: { status: string }) => {
    setFailure(null);
    try {
      await setOwnStatus({ data });
    } catch (error) {
      setFailure(error instanceof Error ? error.message : GENERIC_ERROR_MESSAGE);
      return;
    }
    // Remounts this section with the saved values (its `key`).
    await refreshSession();
  };

  return (
    <section className={styles.section}>
      <h2>Status</h2>
      <p>Ein kurzer Satz, gern mit Emoji, etwa was gerade in deinem Ofen ist.</p>
      <FormWithSchema config={{ schema: statusSchema, defaultValues: { status }, onSubmit: save }}>
        <InputField
          name="status"
          label="Dein Status"
          autoComplete="off"
          placeholder="🍰 Backe gerade Käsekuchen"
          maxLength={STATUS_MAX_LENGTH}
          description={`Höchstens ${STATUS_MAX_LENGTH} Zeichen.`}
        />
        {failure && <FormNotice tone="error">{failure}</FormNotice>}
        <div className={styles.row}>
          <SubmitButton>Status speichern</SubmitButton>
          {status && (
            <Button
              type="button"
              variant="ghost"
              onClick={() => save({ status: '' })}
            >
              Status löschen
            </Button>
          )}
        </div>
      </FormWithSchema>
    </section>
  );
}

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
