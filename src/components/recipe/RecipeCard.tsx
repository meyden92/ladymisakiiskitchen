import { Link } from '@tanstack/react-router';
import { Clock } from 'lucide-react';
import type { RecipeCard as RecipeCardData } from '@/db/queries/recipes';
import { formatMinutes } from '@/libs/recipe';
import { RatingSummary } from './RatingSummary';
import styles from './RecipeCard.module.css';
import { RecipeImage } from './RecipeImage';

/** A recipe in a card list: photo, title, total time, category and Durchschnittsbewertung, the whole card one link. */
export function RecipeCard({ card }: { card: RecipeCardData }) {
  return (
    <Link
      to="/rezepte/$slug"
      params={{ slug: card.slug }}
      className={styles.root}
    >
      <div className={styles.media}>
        {card.cover && (
          <RecipeImage
            image={card.cover}
            alt={card.title}
            sizes="(min-width: 1024px) 22rem, (min-width: 640px) 45vw, 100vw"
            className={styles.image}
          />
        )}
      </div>
      <div className={styles.body}>
        <h3 className={styles.title}>{card.title}</h3>
        <p className={styles.meta}>
          {card.totalMinutes > 0 && (
            <span className={styles.time}>
              <Clock aria-hidden />
              {formatMinutes(card.totalMinutes)}
            </span>
          )}
          <span>{card.category.name}</span>
          {card.rating && <RatingSummary stats={card.rating} />}
        </p>
      </div>
    </Link>
  );
}
