import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { X } from 'lucide-react';
import { useId, useState } from 'react';
import { Input } from '@/components/ui/input';
import { queryKeys } from '@/libs/query-keys';
import { MAX_SEARCH_INGREDIENTS } from '@/schemas/recipe-search-schema';
import { suggestIngredients } from '@/server/fns/ingredients';
import styles from './IngredientFilterField.module.css';

export type ChosenIngredient = { id: string; name: string };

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
  chosen: ChosenIngredient[];
  onChange: (ingredients: ChosenIngredient[]) => void;
}) {
  const labelId = useId();
  const listId = useId();
  const [text, setText] = useState('');
  const [open, setOpen] = useState(false);
  const term = text.trim();
  const full = chosen.length >= MAX_SEARCH_INGREDIENTS;
  const searching = open && term !== '' && !full;
  const { data: suggestions = [] } = useQuery({
    queryKey: queryKeys.ingredients.suggest(term),
    queryFn: () => suggestIngredients({ data: { q: term } }),
    enabled: searching,
    placeholderData: keepPreviousData,
  });
  const offered = suggestions.filter((suggestion) => !chosen.some((entry) => entry.id === suggestion.id));

  return (
    <div
      className={styles.root}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false);
      }}
      onKeyDown={(event) => {
        if (event.key === 'Escape') setOpen(false);
      }}
    >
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
      <div className={styles.picker}>
        <Input
          role="combobox"
          aria-labelledby={labelId}
          aria-expanded={searching}
          aria-controls={listId}
          aria-autocomplete="list"
          autoComplete="off"
          value={text}
          readOnly={full}
          placeholder={full ? `Höchstens ${MAX_SEARCH_INGREDIENTS} Zutaten` : 'Zutat suchen'}
          onChange={(event) => {
            setText(event.target.value);
            setOpen(true);
          }}
        />
        {searching && offered.length > 0 && (
          <ul
            id={listId}
            className={styles.suggestions}
          >
            {offered.map((suggestion) => (
              <li key={suggestion.id}>
                <button
                  type="button"
                  className={styles.suggestion}
                  onClick={() => {
                    onChange([...chosen, { id: suggestion.id, name: suggestion.name }]);
                    setText('');
                    setOpen(false);
                  }}
                >
                  {suggestion.name}
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
