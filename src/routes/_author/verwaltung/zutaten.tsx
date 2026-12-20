import { queryOptions, useQueryClient, useSuspenseQuery } from '@tanstack/react-query';
import { createFileRoute, Link } from '@tanstack/react-router';
import { useState } from 'react';
import { ConfirmDeleteDialog } from '@/components/author/ConfirmDeleteDialog';
import { IngredientDialog, type IngredientDialogTarget } from '@/components/author/IngredientDialog';
import { MergeIngredientDialog } from '@/components/author/MergeIngredientDialog';
import { Button, buttonVariants } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { aisleLabel } from '@/libs/kitchen';
import { queryKeys } from '@/libs/query-keys';
import { listIngredientsSchema } from '@/schemas/catalog-schema';
import { deleteIngredient, listIngredients } from '@/server/fns/ingredients';
import styles from './verwaltung.module.css';

// A hand-typed `?seite=abc` falls back to page 1 instead of failing the page.
const searchSchema = listIngredientsSchema.pick({ q: true }).extend({ seite: listIngredientsSchema.shape.page.catch(1) });

const ingredientsQuery = (search: { q: string; page: number }) =>
  queryOptions({ queryKey: queryKeys.ingredients.list(search), queryFn: () => listIngredients({ data: search }) });

export const Route = createFileRoute('/_author/verwaltung/zutaten')({
  validateSearch: searchSchema,
  loaderDeps: ({ search }) => ({ q: search.q, page: search.seite }),
  loader: ({ context, deps }) => context.queryClient.ensureQueryData(ingredientsQuery(deps)),
  head: () => ({ meta: [{ title: 'Zutaten | Verwaltung | JulsKitchen' }] }),
  component: IngredientsPage,
});

function IngredientsPage() {
  const { q, seite } = Route.useSearch();
  const navigate = Route.useNavigate();
  const { data } = useSuspenseQuery(ingredientsQuery({ q, page: seite }));
  const queryClient = useQueryClient();
  const [dialog, setDialog] = useState<IngredientDialogTarget | null>(null);
  const [merging, setMerging] = useState<{ id: string; name: string } | null>(null);

  return (
    <div className={styles.page}>
      <div className={styles.header}>
        <h1 className={styles.title}>Zutaten</h1>
        <Button onClick={() => setDialog({ kind: 'new' })}>Neue Zutat</Button>
      </div>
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
          name="q"
          defaultValue={q}
          aria-label="Zutaten durchsuchen"
          placeholder="Zutaten durchsuchen"
        />
        <Button
          type="submit"
          variant="secondary"
        >
          Suchen
        </Button>
      </form>

      {data.rows.length === 0 ? (
        <p className={styles.muted}>{q ? `Keine Zutat passt zu „${q}“.` : 'Der Katalog ist noch leer.'}</p>
      ) : (
        <div className={styles.tableWrap}>
          <table className={styles.table}>
            <thead>
              <tr>
                <th scope="col">Name</th>
                <th scope="col">Abteilung</th>
                <th scope="col">Verwendungen</th>
                <th scope="col">Nährwerte</th>
                <th scope="col">
                  <span className="sr-only">Aktionen</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {data.rows.map((row) => (
                <tr key={row.id}>
                  <td>{row.name}</td>
                  <td>{aisleLabel(row.aisle)}</td>
                  <td>{row.usageCount.toLocaleString('de-DE')}</td>
                  <td>{row.hasNutrition ? 'ja' : 'nein'}</td>
                  <td className={styles.actions}>
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => setDialog({ kind: 'edit', id: row.id })}
                    >
                      Bearbeiten
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => setMerging(row)}
                    >
                      Zusammenführen mit …
                    </Button>
                    <ConfirmDeleteDialog
                      title={`„${row.name}“ löschen?`}
                      description="Die Zutat verschwindet aus dem Katalog. Das geht nur, solange kein Rezept sie verwendet."
                      onConfirm={async () => {
                        await deleteIngredient({ data: { id: row.id } });
                        await queryClient.invalidateQueries({ queryKey: queryKeys.ingredients.all });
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

      <IngredientDialog
        target={dialog}
        onClose={() => setDialog(null)}
      />
      <MergeIngredientDialog
        source={merging}
        onClose={() => setMerging(null)}
      />
    </div>
  );
}
