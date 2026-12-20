import type { RatingStats } from '@/libs/rating';
import styles from './RatingSummary.module.css';

const averageFormat = new Intl.NumberFormat('de-DE', { minimumFractionDigits: 1, maximumFractionDigits: 1 });

/** The Durchschnittsbewertung as "4,3 ★ (12)", or "Noch nicht bewertet". */
export function RatingSummary({ stats }: { stats: RatingStats | null }) {
  if (!stats) return <span className={styles.root}>Noch nicht bewertet</span>;
  const average = averageFormat.format(stats.avg);
  const count = stats.count.toLocaleString('de-DE');
  return (
    <span
      role="img"
      aria-label={`Durchschnittsbewertung ${average} von 5 Sternen, ${count} ${stats.count === 1 ? 'Bewertung' : 'Bewertungen'}`}
      className={styles.root}
    >
      {average} <span className={styles.star}>★</span> ({count})
    </span>
  );
}
