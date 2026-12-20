import { queryOptions, useQueryClient, useSuspenseQuery } from '@tanstack/react-query';
import { createFileRoute, Link } from '@tanstack/react-router';
import { useState } from 'react';
import { toast } from 'sonner';
import { FormNotice } from '@/components/account/AccountPanel';
import { Avatar } from '@/components/account/Avatar';
import { SubmitButton } from '@/components/account/SubmitButton';
import { ConfirmDeleteDialog } from '@/components/author/ConfirmDeleteDialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Pager } from '@/components/ui/pager';
import { FormWithSchema, InputField } from '@/components/ui/tanstack-form';
import { useAppMutation } from '@/hooks/use-app-mutation';
import { dayFormat } from '@/libs/dates';
import { GENERIC_ERROR_MESSAGE } from '@/libs/errors';
import { queryKeys } from '@/libs/query-keys';
import { inviteMemberSchema, listMembersSchema } from '@/schemas/member-schema';
import { deleteMember, inviteMember, listMembers, setMemberRole } from '@/server/fns/members';
import styles from './verwaltung.module.css';

// A hand-typed `?seite=abc` falls back to page 1 instead of failing the page.
const searchSchema = listMembersSchema.pick({ q: true }).extend({ seite: listMembersSchema.shape.page.catch(1) });

const membersQuery = (search: { q: string; page: number }) =>
  queryOptions({ queryKey: queryKeys.members.list(search), queryFn: () => listMembers({ data: search }) });

export const Route = createFileRoute('/_author/verwaltung/mitglieder')({
  validateSearch: searchSchema,
  loaderDeps: ({ search }) => ({ q: search.q, page: search.seite }),
  loader: ({ context, deps }) => context.queryClient.ensureQueryData(membersQuery(deps)),
  head: () => ({ meta: [{ title: 'Mitglieder | Verwaltung | JulsKitchen' }] }),
  component: MembersPage,
});

function MembersPage() {
  const { q, seite } = Route.useSearch();
  const navigate = Route.useNavigate();
  const { data } = useSuspenseQuery(membersQuery({ q, page: seite }));
  const queryClient = useQueryClient();
  const { session } = Route.useRouteContext();
  const changeRole = useAppMutation(setMemberRole, {
    invalidates: [queryKeys.members.all],
    onSuccess: (_, { role }) => toast.success(role === 'author' ? 'Das Konto ist jetzt Autorin.' : 'Das Konto ist jetzt Mitglied.'),
  });

  return (
    <div className={styles.page}>
      <h1 className={styles.title}>Mitglieder</h1>
      <InviteForm />
      <form
        role="search"
        className={styles.search}
        onSubmit={(event) => {
          event.preventDefault();
          const value = String(new FormData(event.currentTarget).get('q') ?? '').trim();
          navigate({ search: { q: value, seite: 1 } });
        }}
      >
        <Input
          key={q}
          type="search"
          name="q"
          defaultValue={q}
          aria-label="Mitglieder durchsuchen"
          placeholder="Benutzername oder E-Mail-Adresse"
        />
        <Button
          type="submit"
          variant="secondary"
        >
          Suchen
        </Button>
      </form>

      {data.rows.length === 0 ? (
        <p className={styles.muted}>{q ? `Kein Mitglied passt zu „${q}“.` : 'Noch keine Mitglieder.'}</p>
      ) : (
        <div className={styles.tableWrap}>
          <table className={styles.table}>
            <thead>
              <tr>
                <th scope="col">Konto</th>
                <th scope="col">Rolle</th>
                <th scope="col">Registriert</th>
                <th scope="col">Bestätigt</th>
                <th scope="col">Bewertungen</th>
                <th scope="col">
                  <span className="sr-only">Aktionen</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {data.rows.map((row) => (
                <tr key={row.id}>
                  <td>
                    <div className={styles.member}>
                      <Avatar
                        imageId={row.avatarImageId}
                        name={row.username ?? row.email}
                        size="sm"
                      />
                      <div>
                        {row.username && <div>{row.username}</div>}
                        <div className={row.username ? styles.muted : undefined}>{row.email}</div>
                        {row.status && <div className={styles.muted}>{row.status}</div>}
                      </div>
                    </div>
                  </td>
                  <td>{row.role === 'author' ? 'Autorin' : 'Mitglied'}</td>
                  <td>{dayFormat.format(row.createdAt)}</td>
                  <td>{row.emailVerified ? 'ja' : 'nein'}</td>
                  <td>{row.ratingCount.toLocaleString('de-DE')}</td>
                  <td className={styles.actions}>
                    {/* Only a confirmed account becomes an Autorin (`setAccountRole`); nobody changes their own role. */}
                    {row.id !== session?.user.id && (row.role === 'author' || row.emailVerified) && (
                      <Button
                        size="sm"
                        variant="ghost"
                        disabled={changeRole.isPending}
                        onClick={() => changeRole.mutate({ userId: row.id, role: row.role === 'author' ? 'member' : 'author' })}
                      >
                        {row.role === 'author' ? 'Zum Mitglied machen' : 'Zur Autorin machen'}
                      </Button>
                    )}
                    {row.role === 'member' && (
                      <ConfirmDeleteDialog
                        title={`Konto von ${row.email} löschen?`}
                        description="Das Konto wird endgültig gelöscht, mit Bewertungen, Merkliste, Notizen und Einkaufsliste. Die Bewertungen verschwinden aus den Durchschnitten."
                        onConfirm={async () => {
                          await deleteMember({ data: { userId: row.id } });
                          await queryClient.invalidateQueries({ queryKey: queryKeys.members.all });
                        }}
                      />
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <Pager
        page={data.page}
        pageCount={data.pageCount}
        link={(target, props) => (
          <Link
            to="."
            search={{ q, seite: target }}
            {...props}
          />
        )}
      />
    </div>
  );
}

/** "Einladen": opens an account for the address and mails it the link to set a password; the field empties after it. */
function InviteForm() {
  const queryClient = useQueryClient();
  const [failure, setFailure] = useState<string | null>(null);
  // Remounting the form is how it empties after a send.
  const [round, setRound] = useState(0);

  return (
    <FormWithSchema
      key={round}
      className={styles.inlineForm}
      config={{
        schema: inviteMemberSchema,
        defaultValues: { email: '' },
        onSubmit: async ({ email }) => {
          setFailure(null);
          try {
            await inviteMember({ data: { email } });
          } catch (error) {
            setFailure(error instanceof Error ? error.message : GENERIC_ERROR_MESSAGE);
            return;
          }
          toast.success(`Die Einladung an ${email} ist verschickt.`);
          await queryClient.invalidateQueries({ queryKey: queryKeys.members.all });
          setRound((n) => n + 1);
        },
      }}
    >
      <div className={styles.inlineFormRow}>
        <InputField
          name="email"
          label="Mitglied einladen"
          type="email"
          autoComplete="off"
          placeholder="E-Mail-Adresse"
          className={styles.inlineFormField}
        />
        <SubmitButton>Einladen</SubmitButton>
      </div>
      {failure && <FormNotice tone="error">{failure}</FormNotice>}
    </FormWithSchema>
  );
}
