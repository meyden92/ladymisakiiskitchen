import { queryOptions, useSuspenseQuery } from '@tanstack/react-query';
import { createFileRoute, Link } from '@tanstack/react-router';
import { RecipeStatusBadge } from '@/components/author/RecipeStatusBadge';
import { buttonVariants } from '@/components/ui/button';
import { queryKeys } from '@/libs/query-keys';
import { listRecipesForAuthor } from '@/server/fns/recipes';
import styles from './verwaltung.module.css';

const recipesQuery = queryOptions({ queryKey: queryKeys.recipes.forAuthor, queryFn: () => listRecipesForAuthor() });

const changedAt = new Intl.DateTimeFormat('de-DE', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Europe/Berlin' });

export const Route = createFileRoute('/_author/verwaltung/')({
  loader: ({ context }) => context.queryClient.ensureQueryData(recipesQuery),
  head: () => ({ meta: [{ title: 'Rezepte | Verwaltung | JulsKitchen' }] }),
  component: AuthorRecipesPage,
});

function AuthorRecipesPage() {
  const { data } = useSuspenseQuery(recipesQuery);

  return (
    <div className={styles.page}>
      <div className={styles.header}>
        <h1 className={styles.title}>Rezepte</h1>
        <Link
          to="/verwaltung/rezepte/neu"
          className={buttonVariants()}
        >
          Neues Rezept
        </Link>
      </div>
      {data.length === 0 ? (
        <p className={styles.muted}>Noch kein Rezept. Leg dein erstes an!</p>
      ) : (
        <div className={styles.tableWrap}>
          <table className={styles.table}>
            <thead>
              <tr>
                <th scope="col">Titel</th>
                <th scope="col">Status</th>
                <th scope="col">Kategorie</th>
                <th scope="col">Geändert</th>
              </tr>
            </thead>
            <tbody>
              {data.map((row) => (
                <tr key={row.id}>
                  <td>
                    <Link
                      to="/verwaltung/rezepte/$id"
                      params={{ id: row.id }}
                    >
                      {row.title}
                    </Link>
                  </td>
                  <td>
                    <RecipeStatusBadge status={row.status} />
                  </td>
                  <td>{row.categoryName}</td>
                  <td>{changedAt.format(row.updatedAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
