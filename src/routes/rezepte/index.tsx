import { keepPreviousData, useQuery, useSuspenseQuery } from '@tanstack/react-query';
import { createFileRoute, Link, redirect } from '@tanstack/react-router';
import { SearchX, SlidersHorizontal } from 'lucide-react';
import { useEffect, useState } from 'react';
import { type ChosenIngredient, IngredientFilterField } from '@/components/recipe/IngredientFilterField';
import { RecipeCard } from '@/components/recipe/RecipeCard';
import { activeFilterCount, RecipeFilters } from '@/components/recipe/RecipeFilters';
import { RecipeSearchField } from '@/components/recipe/RecipeSearchField';
import { categoriesQuery, recipeListQuery, tagsQuery } from '@/components/recipe/recipe-queries';
import { Button } from '@/components/ui/button';
import { Empty, EmptyContent, EmptyHeader, EmptyMedia, EmptyTitle } from '@/components/ui/empty';
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from '@/components/ui/sheet';
import {
  RECIPE_SEARCH_PARAM_LABELS,
  type RecipeSearch,
  type RecipeSearchParam,
  recipeSearchSchema,
  validateRecipeSearch,
  withoutUnknownTaxonomy,
} from '@/schemas/recipe-search-schema';
import styles from './index.module.css';

export const Route = createFileRoute('/rezepte/')({
  validateSearch: validateRecipeSearch,
  // No `loaderDeps`: a new search keeps this match, so the loader refreshes in the background and the
  // page (with the search field the visitor is typing in) stays mounted instead of a pending screen.
  loader: async ({ context, location }) => {
    const [categories, tags] = await Promise.all([
      context.queryClient.ensureQueryData(categoriesQuery),
      context.queryClient.ensureQueryData(tagsQuery),
    ]);
    // A category or tag that does not exist leaves the URL, so the filter bar never holds it.
    const known = withoutUnknownTaxonomy(validateRecipeSearch(location.search), {
      categorySlugs: categories.map((entry) => entry.slug),
      tagSlugs: tags.map((entry) => entry.slug),
    });
    if (known) throw redirect({ to: '/rezepte', search: known, replace: true });
    await context.queryClient.ensureQueryData(recipeListQuery({ search: recipeSearchSchema.parse(location.search) }));
  },
  head: () => ({ meta: [{ title: 'Rezepte | JulsKitchen' }] }),
  component: RecipesPage,
});

function RecipesPage() {
  const { ignoriert, ...search } = Route.useSearch();
  const navigate = Route.useNavigate();
  const { data: categories } = useSuspenseQuery(categoriesQuery);
  const { data: tags } = useSuspenseQuery(tagsQuery);
  const { data: result } = useQuery({ ...recipeListQuery({ search }), placeholderData: keepPreviousData });
  // Names of ingredients picked here before the server has answered with them.
  const [picked, setPicked] = useState<ChosenIngredient[]>([]);
  const [filtersOpen, setFiltersOpen] = useState(false);
  // The notice about ignored parameters, kept after `ignoriert` left the URL, until the next change.
  const [notice, setNotice] = useState<RecipeSearchParam[]>([]);

  useEffect(() => {
    if (!ignoriert) return;
    setNotice(ignoriert);
    void navigate({ search: (previous) => ({ ...previous, ignoriert: undefined }), replace: true });
  }, [ignoriert, navigate]);

  /** Applies a change; any change but paging starts again on the first page. */
  const update = (change: Partial<RecipeSearch>) => {
    setNotice([]);
    return navigate({ search: (previous) => ({ ...previous, ignoriert: undefined, seite: undefined, ...change }) });
  };

  const ignored = new Set<RecipeSearchParam>([...(ignoriert ?? notice), ...(result?.ignored ?? [])]);
  const names = new Map([...picked, ...(result?.ingredients ?? [])].map((entry) => [entry.id, entry.name]));
  const chosen = (ids: string[] | undefined): ChosenIngredient[] => (ids ?? []).map((id) => ({ id, name: names.get(id) ?? '…' }));
  const chooseIngredients = (param: 'mit' | 'ohne', ingredients: ChosenIngredient[]) => {
    setPicked((previous) => [...previous, ...ingredients]);
    update({ [param]: ingredients.length > 0 ? ingredients.map((entry) => entry.id) : undefined });
  };
  const filterCount = activeFilterCount(search);

  return (
    <div className={styles.root}>
      <h1 className={styles.title}>Rezepte</h1>
      <RecipeSearchField
        value={search.q ?? ''}
        searchWhileTyping
        onSearch={(q) => update({ q: q || undefined })}
      />
      {ignored.size > 0 && (
        <p
          role="status"
          className={styles.notice}
        >
          Ein Teil der Suche in der Adresse passt nicht und wird ignoriert:{' '}
          {[...ignored].map((param) => RECIPE_SEARCH_PARAM_LABELS[param]).join(', ')}.
        </p>
      )}

      <div className={styles.layout}>
        <aside
          aria-label="Filter"
          className={styles.sidebar}
        >
          <RecipeFilters
            search={search}
            categories={categories}
            tags={tags}
            onChange={update}
          />
        </aside>

        <div className={styles.main}>
          <section
            aria-labelledby="was-kann-ich-kochen"
            className={styles.cook}
          >
            <h2 id="was-kann-ich-kochen">Was kann ich kochen?</h2>
            <div className={styles.cookFields}>
              <IngredientFilterField
                label="Muss enthalten"
                chosen={chosen(search.mit)}
                onChange={(ingredients) => chooseIngredients('mit', ingredients)}
              />
              <IngredientFilterField
                label="Darf nicht enthalten"
                chosen={chosen(search.ohne)}
                onChange={(ingredients) => chooseIngredients('ohne', ingredients)}
              />
            </div>
          </section>

          <div className={styles.toolbar}>
            <Sheet
              open={filtersOpen}
              onOpenChange={setFiltersOpen}
            >
              <SheetTrigger
                render={<Button variant="secondary" />}
                aria-label={filterCount > 0 ? `Filter, ${filterCount} aktiv` : 'Filter'}
              >
                <SlidersHorizontal aria-hidden />
                Filter
                {filterCount > 0 && (
                  <span
                    className={styles.count}
                    aria-hidden
                  >
                    {filterCount}
                  </span>
                )}
              </SheetTrigger>
              <SheetContent side="right">
                <SheetHeader>
                  <SheetTitle>Filter</SheetTitle>
                </SheetHeader>
                <div className={styles.sheetBody}>
                  <RecipeFilters
                    search={search}
                    categories={categories}
                    tags={tags}
                    onChange={update}
                  />
                </div>
              </SheetContent>
            </Sheet>
          </div>

          {result?.status === 'conflict' ? (
            <p
              role="alert"
              className={styles.error}
            >
              {result.message}
            </p>
          ) : result && result.items.length === 0 ? (
            <Empty>
              <EmptyHeader>
                <EmptyMedia variant="icon">
                  <SearchX aria-hidden />
                </EmptyMedia>
                <EmptyTitle>Keine Rezepte gefunden</EmptyTitle>
              </EmptyHeader>
              <EmptyContent>
                <Button onClick={() => navigate({ search: {} })}>Filter zurücksetzen</Button>
              </EmptyContent>
            </Empty>
          ) : (
            result && (
              <section
                aria-labelledby="ergebnisse"
                className={styles.results}
              >
                <h2
                  id="ergebnisse"
                  className={styles.resultCount}
                >
                  {result.total === 1 ? '1 Rezept' : `${result.total.toLocaleString('de-DE')} Rezepte`}
                </h2>
                <ul className={styles.cards}>
                  {result.items.map((card) => (
                    <li key={card.id}>
                      <RecipeCard card={card} />
                    </li>
                  ))}
                </ul>
                {result.pageCount > 1 && (
                  <nav
                    aria-label="Seiten"
                    className={styles.pagination}
                  >
                    {result.page > 1 ? (
                      <Link
                        to="/rezepte"
                        search={(previous) => ({
                          ...previous,
                          ignoriert: undefined,
                          seite: result.page - 1 === 1 ? undefined : result.page - 1,
                        })}
                        className={styles.pageLink}
                      >
                        Zurück
                      </Link>
                    ) : (
                      <span />
                    )}
                    <span>
                      Seite {result.page} von {result.pageCount}
                    </span>
                    {result.page < result.pageCount ? (
                      <Link
                        to="/rezepte"
                        search={(previous) => ({ ...previous, ignoriert: undefined, seite: result.page + 1 })}
                        className={styles.pageLink}
                      >
                        Weiter
                      </Link>
                    ) : (
                      <span />
                    )}
                  </nav>
                )}
              </section>
            )
          )}
        </div>
      </div>
    </div>
  );
}
