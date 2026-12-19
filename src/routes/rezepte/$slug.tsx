import { queryOptions, useSuspenseQuery } from '@tanstack/react-query';
import { createFileRoute, notFound } from '@tanstack/react-router';
import { Printer } from 'lucide-react';
import { z } from 'zod';
import { NotFoundPage } from '@/components/layout/NotFoundPage';
import { CookModeToggle } from '@/components/recipe/CookModeToggle';
import { IngredientList } from '@/components/recipe/IngredientList';
import { NutritionBox } from '@/components/recipe/NutritionBox';
import { RecipeImage } from '@/components/recipe/RecipeImage';
import { ServingsStepper } from '@/components/recipe/ServingsStepper';
import { Button } from '@/components/ui/button';
import type { RecipeView } from '@/db/queries/recipes';
import { largestImageUrl } from '@/libs/images';
import { nutritionPerServing } from '@/libs/kitchen';
import { queryKeys } from '@/libs/query-keys';
import { difficultyLabel, formatMinutes, SERVINGS_RANGE, servingsLabel } from '@/libs/recipe';
import { getRuntimeConfig } from '@/libs/runtime-config';
import { getRecipeBySlug } from '@/server/fns/recipes';
import styles from './$slug.module.css';

const recipeQuery = (slug: string) =>
  queryOptions({ queryKey: queryKeys.recipes.bySlug(slug), queryFn: () => getRecipeBySlug({ data: { slug } }) });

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
    const { recipe, jsonLd } = page;
    return {
      title: recipe.title,
      summary: recipe.summary,
      url: new URL(`/rezepte/${recipe.slug}`, getRuntimeConfig().siteUrl).toString(),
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
  const { data: page } = useSuspenseQuery(recipeQuery(slug));
  // The loader has thrown notFound() for null.
  if (!page) return null;
  const { recipe } = page;
  const servings = portionen ?? recipe.baseServings;

  return (
    <article className={styles.root}>
      <RecipeHead recipe={recipe} />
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
        <Steps recipe={recipe} />
      </div>
    </article>
  );
}

function RecipeHead({ recipe }: { recipe: RecipeView }) {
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
      {recipe.summary && <p className={styles.summary}>{recipe.summary}</p>}
      <dl className={styles.facts}>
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
        <div>
          <dt>Schwierigkeit</dt>
          <dd>{difficultyLabel(recipe.difficulty)}</dd>
        </div>
        <div>
          <dt>Kategorie</dt>
          <dd>
            {/* Plain links: the recipe list with its filters is its own route. */}
            <a
              href={`/rezepte?kategorie=${encodeURIComponent(recipe.category.slug)}`}
              className={styles.categoryLink}
            >
              {recipe.category.name}
            </a>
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
              <a href={`/rezepte?tags=${encodeURIComponent(tag.slug)}`}>{tag.name}</a>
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
        <CookModeToggle />
      </div>
    </header>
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
