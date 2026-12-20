import type { Nutrition } from '@/libs/kitchen';
import styles from './NutritionBox.module.css';

const grams = (value: number) => `${value.toLocaleString('de-DE')} g`;

/** Nutrition per serving from `nutritionPerServing`; nothing at all when it found no values (`null`). */
export function NutritionBox({ nutrition }: { nutrition: Nutrition | null }) {
  if (!nutrition) return null;
  const rows = [
    { label: 'Energie', value: `${nutrition.kcal.toLocaleString('de-DE')} kcal` },
    { label: 'Eiweiß', value: grams(nutrition.protein) },
    { label: 'Fett', value: grams(nutrition.fat) },
    { label: 'Kohlenhydrate', value: grams(nutrition.carbs) },
  ];
  return (
    <section
      aria-labelledby="naehrwerte"
      className={styles.root}
    >
      <h2
        id="naehrwerte"
        className={styles.title}
      >
        Nährwerte pro Portion
      </h2>
      <dl className={styles.values}>
        {rows.map((row) => (
          <div key={row.label}>
            <dt>{row.label}</dt>
            <dd>{row.value}</dd>
          </div>
        ))}
      </dl>
      {nutrition.missing.length > 0 && <p className={styles.note}>ohne: {nutrition.missing.join(', ')}</p>}
      <p className={styles.note}>Nährwerte und Umrechnungen basierend auf USDA FoodData Central</p>
    </section>
  );
}
