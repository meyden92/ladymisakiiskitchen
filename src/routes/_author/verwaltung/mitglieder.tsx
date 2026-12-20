import { queryOptions, useQueryClient, useSuspenseQuery } from '@tanstack/react-query';
import { createFileRoute, Link } from '@tanstack/react-router';
import { ConfirmDeleteDialog } from '@/components/author/ConfirmDeleteDialog';
import { Button, buttonVariants } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { queryKeys } from '@/libs/query-keys';
import { listMembersSchema } from '@/schemas/member-schema';
import { deleteMember, listMembers } from '@/server/fns/members';
import styles from './verwaltung.module.css';

// A hand-typed `?seite=abc` falls back to page 1 instead of failing the page.
const searchSchema = listMembersSchema.pick({ q: true }).extend({ seite: listMembersSchema.shape.page.catch(1) });

const membersQuery = (search: { q: string; page: number }) =>
  queryOptions({ queryKey: queryKeys.members.list(search), queryFn: () => listMembers({ data: search }) });

const registeredAt = new Intl.DateTimeFormat('de-DE', { dateStyle: 'medium', timeZone: 'Europe/Berlin' });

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

  return (
    <div className={styles.page}>
      <h1 className={styles.title}>Mitglieder</h1>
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
          placeholder="E-Mail-Adresse"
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
                <th scope="col">E-Mail-Adresse</th>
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
                  <td>{row.email}</td>
                  <td>{registeredAt.format(row.createdAt)}</td>
                  <td>{row.emailVerified ? 'ja' : 'nein'}</td>
                  <td>{row.ratingCount.toLocaleString('de-DE')}</td>
                  <td className={styles.actions}>
                    <ConfirmDeleteDialog
                      title={`Konto von ${row.email} löschen?`}
                      description="Das Konto wird endgültig gelöscht, mit Bewertungen, Merkliste, Notizen und Einkaufsliste. Die Bewertungen verschwinden aus den Durchschnitten."
                      onConfirm={async () => {
                        await deleteMember({ data: { userId: row.id } });
                        await queryClient.invalidateQueries({ queryKey: queryKeys.members.all });
                      }}
                    />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {data.pageCount > 1 && (
        <nav
          aria-label="Seiten"
          className={styles.pager}
        >
          {data.page > 1 && (
            <Link
              to="."
              search={{ q, seite: data.page - 1 }}
              className={buttonVariants({ variant: 'outline', size: 'sm' })}
            >
              Zurück
            </Link>
          )}
          <span className={styles.muted}>
            Seite {data.page} von {data.pageCount}
          </span>
          {data.page < data.pageCount && (
            <Link
              to="."
              search={{ q, seite: data.page + 1 }}
              className={buttonVariants({ variant: 'outline', size: 'sm' })}
            >
              Weiter
            </Link>
          )}
        </nav>
      )}
    </div>
  );
}
