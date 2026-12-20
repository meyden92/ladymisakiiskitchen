import { X } from 'lucide-react';
import { useId, useState } from 'react';
import { IngredientCombobox } from '@/components/ingredients/IngredientCombobox';
import type { NamedIngredient } from '@/libs/kitchen';
import { MAX_SEARCH_INGREDIENTS } from '@/schemas/recipe-search-schema';
import styles from './IngredientFilterField.module.css';

/**
 * One side of „Was kann ich kochen?“: the chosen ingredients as removable
 * chips, then an autocomplete over the catalogue that adds the picked one.
 */
export function IngredientFilterField({
  label,
  chosen,
  onChange,
}: {
  label: string;
  chosen: NamedIngredient[];
  onChange: (ingredients: NamedIngredient[]) => void;
}) {
  const labelId = useId();
  const [text, setText] = useState('');
  const full = chosen.length >= MAX_SEARCH_INGREDIENTS;

  return (
    <div className={styles.root}>
      <span
        id={labelId}
        className={styles.label}
      >
        {label}
      </span>
      {chosen.length > 0 && (
        <ul
          className={styles.chips}
          aria-labelledby={labelId}
        >
          {chosen.map((entry) => (
            <li
              key={entry.id}
              className={styles.chip}
            >
              {entry.name}
              <button
                type="button"
                aria-label={`${entry.name} entfernen aus „${label}“`}
                className={styles.remove}
                onClick={() => onChange(chosen.filter((candidate) => candidate.id !== entry.id))}
              >
                <X
                  size={14}
                  aria-hidden
                />
              </button>
            </li>
          ))}
        </ul>
      )}
      <IngredientCombobox
        labelledBy={labelId}
        text={text}
        onTextChange={setText}
        omit={chosen.map((entry) => entry.id)}
        readOnly={full}
        placeholder={full ? `Höchstens ${MAX_SEARCH_INGREDIENTS} Zutaten` : 'Zutat suchen'}
        onPick={(ingredient) => {
          onChange([...chosen, ingredient]);
          setText('');
        }}
      />
    </div>
  );
}
