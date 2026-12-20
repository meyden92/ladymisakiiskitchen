import { Minus, Plus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { SERVINGS_RANGE } from '@/libs/recipe';
import styles from './ServingsStepper.module.css';

/** − / number / + for the servings a recipe is shown in, within `SERVINGS_RANGE`. */
export function ServingsStepper({ value, onChange }: { value: number; onChange: (servings: number) => void }) {
  return (
    <div
      role="group"
      aria-label="Portionen"
      className={styles.root}
      data-print="hide"
    >
      <Button
        variant="outline"
        size="icon-lg"
        className={styles.step}
        aria-label="Weniger Portionen"
        disabled={value <= SERVINGS_RANGE.min}
        onClick={() => onChange(value - 1)}
      >
        <Minus aria-hidden />
      </Button>
      <output
        aria-live="polite"
        className={styles.value}
      >
        {value}
      </output>
      <Button
        variant="outline"
        size="icon-lg"
        className={styles.step}
        aria-label="Mehr Portionen"
        disabled={value >= SERVINGS_RANGE.max}
        onClick={() => onChange(value + 1)}
      >
        <Plus aria-hidden />
      </Button>
    </div>
  );
}
