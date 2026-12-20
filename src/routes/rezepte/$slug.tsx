import { queryOptions, useQueryClient, useSuspenseQuery } from '@tanstack/react-query';
import { createFileRoute, Link, notFound, useLocation } from '@tanstack/react-router';
import { Printer } from 'lucide-react';
import { z } from 'zod';
import { NotFoundPage } from '@/components/layout/NotFoundPage';
import { CookModeToggle } from '@/components/recipe/CookModeToggle';
import { IngredientList } from '@/components/recipe/IngredientList';
import { NutritionBox } from '@/components/recipe/NutritionBox';
import { RatingSummary } from '@/components/recipe/RatingSummary';
import { RecipeImage } from '@/components/recipe/RecipeImage';
import { ServingsStepper } from '@/components/recipe/ServingsStepper';
import { StarRating } from '@/components/recipe/StarRating';
import { RecipeNoteSection } from '@/components/saved/RecipeNoteSection';
import { SaveRecipeButton } from '@/components/saved/SaveRecipeButton';
import { memberRecipeStateQuery } from '@/components/saved/saved-queries';
import { ShoppingListButton } from '@/components/shopping-list/ShoppingListButton';
import { Button } from '@/components/ui/button';
import type { RecipeView } from '@/db/queries/recipes';
import { useAppMutation } from '@/hooks/use-app-mutation';
import { largestImageUrl } from '@/libs/images';
import { nutritionPerServing } from '@/libs/kitchen';
import { queryKeys } from '@/libs/query-keys';
import type { Stars } from '@/libs/rating';
import { difficultyLabel, formatMinutes, SERVINGS_RANGE, servingsLabel } from '@/libs/recipe';
import { clearRating, getRecipeRatingState, setRating } from '@/server/fns/ratings';
import { getRecipeBySlug } from '@/server/fns/recipes';
import styles from './$slug.module.css';

const recipeQuery = (slug: string) =>
  queryOptions({ queryKey: queryKeys.recipes.bySlug(slug), queryFn: () => getRecipeBySlug({ data: { slug } }) });

const ratingStateQuery = (recipeId: string) =>
  queryOptions({ queryKey: queryKeys.ratings.byRecipe(recipeId), queryFn: () => getRecipeRatingState({ data: { recipeId } }) });

/** `portionen` out of range or not a whole number counts as absent: the page shows the Grundportionenzahl. */
const searchSchema = z.object({
  portionen: z.coerce.number().int().min(SERVINGS_RANGE.min).max(SERVINGS_RANGE.max).optional().catch(undefined),
});

export const Route = createFileRoute('/rezepte/$slug')({
  validateSearch: searchSchema,
  loader: async ({ context, params }) => {
    const page = await context.queryClient.ensureQueryData(recipeQuery(params.slug));
    // Unknown, and drafts for everyone but the author.
    if (!page) throw notFound();
    const { recipe, jsonLd, url } = page;
    await Promise.all([
      context.queryClient.ensureQueryData(ratingStateQuery(recipe.id)),
      context.queryClient.ensureQueryData(memberRecipeStateQuery(recipe.id)),
    ]);
    return {
      title: recipe.title,
      summary: recipe.summary,
      url,
      image: recipe.cover ? largestImageUrl(recipe.cover) : null,
      jsonLd,
    };
  },
  head: ({ loaderData }) => {
    if (!loaderData) return { meta: [{ title: 'Seite nicht gefunden | JulsKitchen' }] };
    const { title, summary, url, image, jsonLd } = loaderData;
    return {
      meta: [
        { title: `${title} – JulsKitchen` },
        { name: 'description', content: summary },
        { property: 'og:type', content: 'article' },
        { property: 'og:title', content: title },
        { property: 'og:description', content: summary },
        { property: 'og:url', content: url },
        ...(image ? [{ property: 'og:image', content: image }] : []),
        { name: 'twitter:card', content: 'summary_large_image' },
        { name: 'twitter:title', content: title },
        ...(image ? [{ name: 'twitter:image', content: image }] : []),
        { 'script:ld+json': jsonLd },
      ],
      links: [{ rel: 'canonical', href: url }],
    };
  },
  notFoundComponent: NotFoundPage,
  component: RecipePage,
});

/**
 * The recipe page: the head (photo, title, facts), the ingredient column with
 * servings and nutrition, and the steps. Parts that make no sense on paper
 * carry `data-print="hide"`.
 */
function RecipePage() {
  const { slug } = Route.useParams();
  const { portionen } = Route.useSearch();
  const navigate = Route.useNavigate();
  const { session } = Route.useRouteContext();
  const { data: page } = useSuspenseQuery(recipeQuery(slug));
  // The loader throws notFound() for null; a cached copy refetched after the recipe went away lands here.
  if (!page) return <NotFoundPage />;
  const { recipe } = page;
  const servings = portionen ?? recipe.baseServings;
  // The author keeps a Merkliste, Notizen and an Einkaufsliste, but does not rate her own recipes.
  const isAuthor = session?.user.role === 'author';

  return (
    <article className={styles.root}>
      <RecipeHead
        recipe={recipe}
        servings={servings}
      />
      <div className={styles.body}>
        <div className={styles.side}>
          <section
            aria-labelledby="zutaten"
            className={styles.ingredients}
          >
            <div className={styles.ingredientsHead}>
              <h2 id="zutaten">Zutaten</h2>
              <ServingsStepper
                value={servings}
                // Same page, new numbers: no page transition, no jump to the top.
                onChange={(next) => navigate({ search: { portionen: next }, replace: true, resetScroll: false, viewTransition: false })}
              />
            </div>
            <p className={styles.servings}>für {servingsLabel(servings)}</p>
            <IngredientList
              groups={recipe.groups}
              baseServings={recipe.baseServings}
              servings={servings}
            />
          </section>
          <NutritionBox
            nutrition={nutritionPerServing(
              recipe.groups.flatMap((group) => group.lines),
              recipe.baseServings,
            )}
          />
        </div>
        {/* Inside the two-column body, so the ingredient column stays in view down to the page's end. */}
        <div className={styles.main}>
          {/* Here, not under the ingredients: a taller ingredient column no longer stays in view down to the page's end. */}
          <RecipeNoteSection recipeId={recipe.id} />
          <Steps recipe={recipe} />
          {!isAuthor && (
            <YourRating
              recipeId={recipe.id}
              signedIn={session !== null}
            />
          )}
        </div>
      </div>
    </article>
  );
}

function RecipeHead({ recipe, servings }: { recipe: RecipeView; servings: number }) {
  const { data: ratingState } = useSuspenseQuery(ratingStateQuery(recipe.id));
  const times = [
    { label: 'Arbeitszeit', minutes: recipe.prepMinutes },
    { label: 'Koch-/Backzeit', minutes: recipe.cookMinutes },
    { label: 'Ruhezeit', minutes: recipe.restMinutes },
  ].filter((time) => time.minutes !== null && time.minutes > 0);

  return (
    <header className={styles.head}>
      {recipe.status === 'draft' && <p className={styles.draft}>Entwurf: Nur du siehst dieses Rezept.</p>}
      {recipe.cover && (
        <RecipeImage
          image={recipe.cover}
          alt={recipe.title}
          sizes="(min-width: 1024px) 72rem, 100vw"
          className={styles.cover}
        />
      )}
      <h1 className={styles.title}>{recipe.title}</h1>
      <p className={styles.rating}>
        <RatingSummary stats={ratingState.stats} />
      </p>
      {recipe.summary && <p className={styles.summary}>{recipe.summary}</p>}
      <dl className={styles.facts}>
        {/* A recipe without any time says nothing about it rather than "0 Min." */}
        {recipe.totalMinutes > 0 && (
          <div>
            <dt>Gesamtzeit</dt>
            <dd>
              {formatMinutes(recipe.totalMinutes)}
              {times.length > 1 && (
                <span className={styles.breakdown}>
                  {' '}
                  ({times.map((time) => `${time.label} ${formatMinutes(time.minutes ?? 0)}`).join(', ')})
                </span>
              )}
            </dd>
          </div>
        )}
        <div>
          <dt>Schwierigkeit</dt>
          <dd>{difficultyLabel(recipe.difficulty)}</dd>
        </div>
        <div>
          <dt>Kategorie</dt>
          <dd>
            <Link
              to="/rezepte"
              search={{ kategorie: recipe.category.slug }}
              className={styles.categoryLink}
            >
              {recipe.category.name}
            </Link>
          </dd>
        </div>
      </dl>
      {recipe.tags.length > 0 && (
        <ul
          className={styles.tags}
          aria-label="Tags"
        >
          {recipe.tags.map((tag) => (
            <li key={tag.id}>
              <Link
                to="/rezepte"
                search={{ tags: [tag.slug] }}
              >
                {tag.name}
              </Link>
            </li>
          ))}
        </ul>
      )}
      <div
        className={styles.actions}
        data-print="hide"
      >
        <Button
          variant="outline"
          className={styles.action}
          onClick={() => window.print()}
        >
          <Printer
            aria-hidden
            data-icon="inline-start"
          />
          Drucken
        </Button>
        <SaveRecipeButton
          recipeId={recipe.id}
          className={styles.action}
        />
        <RecipeShoppingListButton
          recipeId={recipe.id}
          servings={servings}
        />
        <CookModeToggle />
      </div>
    </header>
  );
}

/** „Auf die Einkaufsliste“ only for a recipe on the account's Merkliste, starting at the Portionen the page shows. */
function RecipeShoppingListButton({ recipeId, servings }: { recipeId: string; servings: number }) {
  const { data: state } = useSuspenseQuery(memberRecipeStateQuery(recipeId));
  if (!state?.saved) return null;
  return (
    <ShoppingListButton
      recipeId={recipeId}
      servings={servings}
      onShoppingList={state.onShoppingList}
      className={styles.action}
    />
  );
}

function Steps({ recipe }: { recipe: RecipeView }) {
  return (
    <section
      aria-labelledby="zubereitung"
      className={styles.steps}
    >
      <h2 id="zubereitung">Zubereitung</h2>
      <ol className={styles.stepList}>
        {recipe.steps.map((step, index) => (
          <li key={step.id}>
            <p className={styles.stepText}>{step.text}</p>
            {step.image && (
              <RecipeImage
                image={step.image}
                alt={`${recipe.title}, Schritt ${index + 1}`}
                sizes="(min-width: 1024px) 46rem, 100vw"
                className={styles.stepImage}
              />
            )}
          </li>
        ))}
      </ol>
    </section>
  );
}

/**
 * The member's own Bewertung: choosing a star sets or changes it, shown at
 * once while the server stores it. A visitor is sent to sign in and comes
 * back to the recipe.
 */
function YourRating({ recipeId, signedIn }: { recipeId: string; signedIn: boolean }) {
  const { data: state } = useSuspenseQuery(ratingStateQuery(recipeId));
  const queryClient = useQueryClient();
  const navigate = Route.useNavigate();
  const location = useLocation();
  const key = queryKeys.ratings.byRecipe(recipeId);
  // Cards and the JSON-LD carry the Durchschnittsbewertung too.
  const invalidates = [key, queryKeys.recipes.all];
  const resync = () => queryClient.invalidateQueries({ queryKey: key });
  const set = useAppMutation(setRating, { invalidates, onError: resync });
  const clear = useAppMutation(clearRating, { invalidates, onError: resync });

  function showOwn(own: Stars | null) {
    queryClient.setQueryData(ratingStateQuery(recipeId).queryKey, (old) => old && { ...old, own });
  }

  function choose(stars: Stars) {
    if (!signedIn) {
      navigate({ to: '/anmelden', search: { redirect: location.href } });
      return;
    }
    showOwn(stars);
    set.mutate({ recipeId, stars });
  }

  return (
    <section
      aria-labelledby="deine-bewertung"
      className={styles.yourRating}
      data-print="hide"
    >
      <h2 id="deine-bewertung">Deine Bewertung</h2>
      <StarRating
        value={state.own}
        onChange={choose}
      />
      {state.own !== null && (
        <Button
          variant="link"
          className={styles.action}
          onClick={() => {
            showOwn(null);
            clear.mutate({ recipeId });
          }}
        >
          Bewertung zurückziehen
        </Button>
      )}
    </section>
  );
}
