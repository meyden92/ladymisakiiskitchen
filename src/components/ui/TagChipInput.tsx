import { X } from 'lucide-react';
import { useId, useState } from 'react';
import styles from './TagChipInput.module.css';

type TagChipInputProps = {
  tags: string[];
  onChange: (tags: string[]) => void;
  /** Offered while typing (a `<datalist>`); any other text is accepted too. */
  suggestions?: string[];
};

/**
 * A tag field: committed tags as removable chips, then a bare input; the recipe
 * editor's tags. Enter or a comma commits, Backspace on an empty input takes the
 * last chip back, and blurring commits whatever is half-typed so a tag is never
 * lost by clicking away. Tags are lowercased and de-duplicated, so the same tag
 * typed in another case is not added twice.
 */
function TagChipInput({ tags, onChange, suggestions }: TagChipInputProps) {
  const listId = useId();
  const [draft, setDraft] = useState('');

  const commit = () => {
    const tag = draft.trim().toLowerCase();
    setDraft('');
    if (!tag || tags.includes(tag)) return;
    onChange([...tags, tag]);
  };

  return (
    <div className={styles.root}>
      {tags.map((tag) => (
        <span
          key={tag}
          className={styles.chip}
        >
          {tag}
          <button
            type="button"
            aria-label={`${tag} entfernen`}
            className={styles.remove}
            onClick={() => onChange(tags.filter((candidate) => candidate !== tag))}
          >
            <X size={11} />
          </button>
        </span>
      ))}
      <input
        value={draft}
        aria-label="Tag hinzufügen"
        list={suggestions ? listId : undefined}
        className={styles.input}
        placeholder="Tag eingeben, Enter drücken"
        onChange={(event) => setDraft(event.target.value)}
        onBlur={commit}
        onKeyDown={(event) => {
          if (event.key === 'Enter' || event.key === ',') {
            event.preventDefault();
            commit();
            return;
          }
          if (event.key === 'Backspace' && !draft && tags.length) onChange(tags.slice(0, -1));
        }}
      />
      {suggestions && (
        <datalist id={listId}>
          {suggestions.map((suggestion) => (
            <option
              key={suggestion}
              value={suggestion}
            />
          ))}
        </datalist>
      )}
    </div>
  );
}

export { TagChipInput };
