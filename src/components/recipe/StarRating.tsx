import { Star } from 'lucide-react';
import { type KeyboardEvent, useRef } from 'react';
import { useHydrated } from '@/hooks/use-hydrated';
import { STARS, type Stars } from '@/libs/rating';
import styles from './StarRating.module.css';

/** Where each key moves the focus, from the index of the focused star. */
const FOCUS_MOVES: Record<string, (index: number) => number> = {
  ArrowRight: (index) => index + 1,
  ArrowUp: (index) => index + 1,
  ArrowLeft: (index) => index - 1,
  ArrowDown: (index) => index - 1,
  Home: () => 0,
  End: () => STARS.length - 1,
};

/**
 * Five star buttons, one tab stop: Tab reaches the chosen star (or the first),
 * the arrow keys, Home and End move between them, Enter or Space chooses.
 */
export function StarRating({ value, onChange }: { value: Stars | null; onChange: (stars: Stars) => void }) {
  const hydrated = useHydrated();
  const buttons = useRef<(HTMLButtonElement | null)[]>([]);

  function moveFocus(event: KeyboardEvent, index: number) {
    const move = FOCUS_MOVES[event.key];
    if (!move) return;
    event.preventDefault();
    buttons.current[Math.min(Math.max(move(index), 0), STARS.length - 1)]?.focus();
  }

  return (
    <div
      role="group"
      aria-label="Deine Bewertung"
      className={styles.root}
    >
      {STARS.map((stars, index) => (
        <button
          key={stars}
          ref={(element) => {
            buttons.current[index] = element;
          }}
          type="button"
          className={styles.star}
          aria-label={`${stars} von 5 Sternen`}
          aria-pressed={value === stars}
          data-filled={value !== null && stars <= value}
          tabIndex={stars === (value ?? 1) ? 0 : -1}
          disabled={!hydrated}
          onClick={() => onChange(stars)}
          onKeyDown={(event) => moveFocus(event, index)}
        >
          <Star aria-hidden />
        </button>
      ))}
    </div>
  );
}
