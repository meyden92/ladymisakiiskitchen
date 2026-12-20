import { useSuspenseQuery } from '@tanstack/react-query';
import { createFileRoute, Link } from '@tanstack/react-router';
import { CookingPot } from 'lucide-react';
import type React from 'react';
import { RecipeCard } from '@/components/recipe/RecipeCard';
import { RecipeSearchField } from '@/components/recipe/RecipeSearchField';
import { categoriesQuery, type RecipeListResult, recipeListQuery } from '@/components/recipe/recipe-queries';
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from '@/components/ui/empty';
import type { RecipeCard as RecipeCardData } from '@/db/queries/recipes';
import { squareImageUrl } from '@/libs/images';
import styles from './index.module.css';

const SECTION_LIMIT = 6;

const newestQuery = recipeListQuery({ search: { sortierung: 'neu' }, limit: SECTION_LIMIT });
// Stars run from 1 to 5, so `minSterne: 1` keeps exactly the recipes with at least one Bewertung.
const popularQuery = recipeListQuery({ search: { sortierung: 'beliebt', minSterne: 1 }, limit: SECTION_LIMIT });

export const Route = createFileRoute('/')({
  loader: ({ context }) =>
    Promise.all([
      context.queryClient.ensureQueryData(newestQuery),
      context.queryClient.ensureQueryData(popularQuery),
      context.queryClient.ensureQueryData(categoriesQuery),
    ]),
  component: HomePage,
});

function HomePage() {
  // Without ingredient filters neither search can be a conflict; the narrowing only satisfies the type.
  const newest = cardsOf(useSuspenseQuery(newestQuery).data);
  const popular = cardsOf(useSuspenseQuery(popularQuery).data);
  const { data: categories } = useSuspenseQuery(categoriesQuery);
  const navigate = Route.useNavigate();

  return (
    <div className={styles.root}>
      <div className={styles.top}>
        <h1 className={styles.title}>Was zauberst du heute?</h1>
        <div className={styles.search}>
          <RecipeSearchField
            value=""
            onSearch={(q) => navigate({ to: '/rezepte', search: q ? { q } : {} })}
          />
        </div>
      </div>
      <p className={styles.lead}>Bunte Rezepte für glückliche Herbivoren.</p>
      <section
        aria-labelledby="kategorien"
        className={`${styles.section} ${styles.categorySection}`}
      >
        {/* Hidden: the circles speak for themselves, but the region keeps its name for screen readers. */}
        <h2
          id="kategorien"
          className="sr-only"
        >
          Kategorien
        </h2>
        <ul
          className={styles.categories}
          // Two even rows: half the categories per row, rounded up. A custom property is not in React's CSSProperties.
          style={{ '--columns': Math.ceil(categories.length / 2) } as React.CSSProperties}
        >
          {categories.map((entry) => (
            <li key={entry.id}>
              <Link
                to="/rezepte"
                search={{ kategorie: entry.slug }}
                className={styles.category}
              >
                <span
                  className={styles.circle}
                  aria-hidden
                >
                  {entry.imageId && (
                    <img
                      src={squareImageUrl(entry.imageId)}
                      alt=""
                      className={styles.circleImage}
                      decoding="async"
                    />
                  )}
                </span>
                {entry.name}
              </Link>
            </li>
          ))}
        </ul>
      </section>
      {newest.length === 0 ? (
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
        <>
          <CardSection
            id="neueste-rezepte"
            title="Neueste Rezepte"
            cards={newest}
          />
          {popular.length > 0 && (
            <CardSection
              id="beliebte-rezepte"
              title="Beliebt"
              cards={popular}
            />
          )}
        </>
      )}
    </div>
  );
}

function cardsOf(result: RecipeListResult): RecipeCardData[] {
  return result.status === 'ok' ? result.items : [];
}

function CardSection({ id, title, cards }: { id: string; title: string; cards: RecipeCardData[] }) {
  return (
    <section
      aria-labelledby={id}
      className={styles.section}
    >
      <h2 id={id}>{title}</h2>
      <ul className={styles.cards}>
        {cards.map((card) => (
          <li key={card.id}>
            <RecipeCard card={card} />
          </li>
        ))}
      </ul>
    </section>
  );
}
