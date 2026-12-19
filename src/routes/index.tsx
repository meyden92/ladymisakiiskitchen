import { queryOptions, useSuspenseQuery } from '@tanstack/react-query';
import { createFileRoute } from '@tanstack/react-router';
import { CookingPot } from 'lucide-react';
import { RecipeCard } from '@/components/recipe/RecipeCard';
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from '@/components/ui/empty';
import { queryKeys } from '@/libs/query-keys';
import { listNewestRecipes } from '@/server/fns/recipes';
import styles from './index.module.css';

const NEWEST_LIMIT = 12;

const newestQuery = queryOptions({
  queryKey: queryKeys.recipes.newest,
  queryFn: () => listNewestRecipes({ data: { limit: NEWEST_LIMIT } }),
});

export const Route = createFileRoute('/')({
  loader: ({ context }) => context.queryClient.ensureQueryData(newestQuery),
  component: HomePage,
});

function HomePage() {
  const { data: recipes } = useSuspenseQuery(newestQuery);

  return (
    <div className={styles.root}>
      <h1 className={styles.title}>Willkommen in Juls Küche</h1>
      <p className={styles.lead}>Schön, dass du da bist! Hier teilt Jul ihre liebsten Rezepte.</p>
      {recipes.length === 0 ? (
        <Empty>
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <CookingPot aria-hidden />
            </EmptyMedia>
            <EmptyTitle>Hier erscheinen bald Juls Rezepte</EmptyTitle>
            <EmptyDescription>Schau bald wieder vorbei.</EmptyDescription>
          </EmptyHeader>
        </Empty>
      ) : (
        <section
          aria-labelledby="neueste-rezepte"
          className={styles.newest}
        >
          <h2 id="neueste-rezepte">Neueste Rezepte</h2>
          <ul className={styles.cards}>
            {recipes.map((card) => (
              <li key={card.id}>
                <RecipeCard card={card} />
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
