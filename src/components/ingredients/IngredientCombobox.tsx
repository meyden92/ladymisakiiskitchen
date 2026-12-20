import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useId, useState } from 'react';
import { Input } from '@/components/ui/input';
import type { NamedIngredient } from '@/libs/kitchen';
import { queryKeys } from '@/libs/query-keys';
import { suggestIngredients } from '@/server/fns/ingredients';
import styles from './IngredientCombobox.module.css';

type Option = { key: string; label: string; select: () => void };

/**
 * A text field that suggests catalogue ingredients for the typed text, as an
 * ARIA combobox: arrow keys move through the suggestions, Enter takes the
 * highlighted one, Escape closes the list. `text` is the caller's, so it
 * decides what the field shows after a pick.
 */
export function IngredientCombobox({
  text,
  onTextChange,
  onPick,
  searching = true,
  omit = [],
  onCreate,
  label,
  labelledBy,
  placeholder,
  readOnly,
}: {
  text: string;
  onTextChange: (text: string) => void;
  onPick: (ingredient: NamedIngredient) => void;
  /** Suggestions show only while this holds, e.g. not while a pick stands. */
  searching?: boolean;
  /** Ids never suggested, e.g. those already chosen. */
  omit?: readonly string[];
  /** Offered after the suggestions while none has exactly the typed name. */
  onCreate?: (name: string) => void;
  label?: string;
  labelledBy?: string;
  placeholder: string;
  readOnly?: boolean;
}) {
  const listId = useId();
  const [open, setOpen] = useState(false);
  const [highlighted, setHighlighted] = useState(-1);
  const term = text.trim();
  const active = open && searching && term !== '' && !readOnly;
  const { data: suggestions = [] } = useQuery({
    queryKey: queryKeys.ingredients.suggest(term),
    queryFn: () => suggestIngredients({ data: { q: term } }),
    enabled: active,
    placeholderData: keepPreviousData,
  });

  const close = () => {
    setOpen(false);
    setHighlighted(-1);
  };
  const offered = suggestions.filter((suggestion) => !omit.includes(suggestion.id));
  const options: Option[] = offered.map((suggestion) => ({
    key: suggestion.id,
    label: suggestion.name,
    select: () => {
      close();
      onPick({ id: suggestion.id, name: suggestion.name });
    },
  }));
  const known = suggestions.some((suggestion) => suggestion.name.toLowerCase() === term.toLowerCase());
  if (onCreate && !known) {
    options.push({
      key: 'create',
      label: `„${term}“ neu anlegen`,
      select: () => {
        close();
        onCreate(term);
      },
    });
  }
  const expanded = active && options.length > 0;
  const optionId = (index: number) => `${listId}-${index}`;

  return (
    <div
      className={styles.root}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) close();
      }}
    >
      <Input
        role="combobox"
        aria-label={label}
        aria-labelledby={labelledBy}
        aria-expanded={expanded}
        aria-controls={expanded ? listId : undefined}
        aria-activedescendant={expanded && highlighted >= 0 ? optionId(highlighted) : undefined}
        aria-autocomplete="list"
        autoComplete="off"
        value={text}
        readOnly={readOnly}
        placeholder={placeholder}
        onChange={(event) => {
          onTextChange(event.target.value);
          setOpen(true);
          setHighlighted(-1);
        }}
        onKeyDown={(event) => {
          if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
            event.preventDefault();
            setOpen(true);
            if (options.length === 0) return;
            const last = options.length - 1;
            const down = event.key === 'ArrowDown';
            setHighlighted((current) => (down ? (current >= last ? 0 : current + 1) : current <= 0 ? last : current - 1));
          } else if (event.key === 'Enter' && expanded && highlighted >= 0) {
            event.preventDefault();
            options[highlighted]?.select();
          } else if (event.key === 'Escape' && expanded) {
            event.preventDefault();
            close();
          }
        }}
      />
      {expanded && (
        <ul
          id={listId}
          role="listbox"
          className={styles.suggestions}
        >
          {options.map((option, index) => (
            // The input keeps focus and drives the list (aria-activedescendant); a click picks too.
            <li
              key={option.key}
              id={optionId(index)}
              role="option"
              aria-selected={index === highlighted}
              className={styles.suggestion}
              onMouseDown={(event) => event.preventDefault()}
              onClick={option.select}
            >
              {option.label}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
