import { queryOptions, useSuspenseQuery } from '@tanstack/react-query';
import { createFileRoute, notFound } from '@tanstack/react-router';
import { NotFoundPage } from '@/components/layout/NotFoundPage';
import { RecipeImage } from '@/components/recipe/RecipeImage';
import type { RecipeView } from '@/db/queries/recipes';
import { formatQuantity } from '@/libs/kitchen';
import { queryKeys } from '@/libs/query-keys';
import { difficultyLabel, formatMinutes } from '@/libs/recipe';
import { getRecipeBySlug } from '@/server/fns/recipes';
import styles from './$slug.module.css';

const recipeQuery = (slug: string) =>
  queryOptions({ queryKey: queryKeys.recipes.bySlug(slug), queryFn: () => getRecipeBySlug({ data: { slug } }) });

export const Route = createFileRoute('/rezepte/$slug')({
  loader: async ({ context, params }) => {
    const recipe = await context.queryClient.ensureQueryData(recipeQuery(params.slug));
    // Unknown, and drafts for everyone but the author.
    if (!recipe) throw notFound();
    return { title: recipe.title, summary: recipe.summary };
  },
  head: ({ loaderData }) => ({
    meta: loaderData
      ? [{ title: `${loaderData.title} | JulsKitchen` }, { name: 'description', content: loaderData.summary }]
      : [{ title: 'Seite nicht gefunden | JulsKitchen' }],
  }),
  notFoundComponent: NotFoundPage,
  component: RecipePage,
});

/**
 * The recipe page in three areas the later tickets extend: the head (photo,
 * title, facts), the ingredient column and the steps.
 */
function RecipePage() {
  const { slug } = Route.useParams();
  const { data: recipe } = useSuspenseQuery(recipeQuery(slug));
  // The loader has thrown notFound() for null.
  if (!recipe) return null;

  return (
    <article className={styles.root}>
      <RecipeHead recipe={recipe} />
      <div className={styles.body}>
        <IngredientColumn recipe={recipe} />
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
          sizes="(min-width: 1024px) 64rem, 100vw"
          className={styles.cover}
        />
      )}
      <h1 className={styles.title}>{recipe.title}</h1>
      {recipe.summary && <p className={styles.summary}>{recipe.summary}</p>}
      <dl className={styles.facts}>
        <div>
          <dt>Kategorie</dt>
          <dd>{recipe.category.name}</dd>
        </div>
        <div>
          <dt>Schwierigkeit</dt>
          <dd>{difficultyLabel(recipe.difficulty)}</dd>
        </div>
        {times.map((time) => (
          <div key={time.label}>
            <dt>{time.label}</dt>
            <dd>{formatMinutes(time.minutes ?? 0)}</dd>
          </div>
        ))}
        <div>
          <dt>Gesamtzeit</dt>
          <dd>{formatMinutes(recipe.totalMinutes)}</dd>
        </div>
      </dl>
      {recipe.tags.length > 0 && (
        <ul
          className={styles.tags}
          aria-label="Tags"
        >
          {recipe.tags.map((tag) => (
            <li key={tag.id}>{tag.name}</li>
          ))}
        </ul>
      )}
    </header>
  );
}

function IngredientColumn({ recipe }: { recipe: RecipeView }) {
  return (
    <section
      aria-labelledby="zutaten"
      className={styles.ingredients}
    >
      <h2 id="zutaten">Zutaten</h2>
      <p className={styles.servings}>für {recipe.baseServings.toLocaleString('de-DE')} Portionen</p>
      {recipe.groups.map((group) => (
        <div key={group.id}>
          {group.name && <h3 className={styles.groupName}>{group.name}</h3>}
          <ul className={styles.lines}>
            {group.lines.map((line) => (
              <li key={line.id}>
                {line.quantity && (
                  <>
                    <span className={styles.quantity}>{formatQuantity(line.quantity)}</span>{' '}
                  </>
                )}
                <span>
                  {line.ingredient.name}
                  {line.note && `, ${line.note}`}
                </span>
                {!line.quantity && <span className={styles.toTaste}> nach Geschmack</span>}
              </li>
            ))}
          </ul>
        </div>
      ))}
    </section>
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
                sizes="(min-width: 1024px) 40rem, 100vw"
                className={styles.stepImage}
              />
            )}
          </li>
        ))}
      </ol>
    </section>
  );
}
