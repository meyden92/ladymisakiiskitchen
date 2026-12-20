import { Search } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import styles from './RecipeSearchField.module.css';

const TYPING_DELAY_MS = 300;

/**
 * The full-text search over the recipes. Enter searches at once; with
 * `searchWhileTyping` a pause of 300 ms in typing searches too. Follows
 * `value` when it changes from outside (the browser's back button), but not
 * when it is the echo of this field's own search, so typing on is never undone.
 */
export function RecipeSearchField({
  value,
  onSearch,
  searchWhileTyping = false,
}: {
  value: string;
  onSearch: (q: string) => void;
  searchWhileTyping?: boolean;
}) {
  const [draft, setDraft] = useState(value);
  const [shown, setShown] = useState(value);
  const sent = useRef(value);
  if (value !== shown) {
    setShown(value);
    if (value !== sent.current) {
      setDraft(value);
      // The URL now holds `value`; searching it again would push a new history entry.
      sent.current = value;
    }
  }

  const search = (q: string) => {
    sent.current = q;
    onSearch(q);
  };

  useEffect(() => {
    const q = draft.trim();
    if (!searchWhileTyping || q === sent.current) return;
    const timer = setTimeout(() => search(q), TYPING_DELAY_MS);
    return () => clearTimeout(timer);
  });

  return (
    <form
      role="search"
      className={styles.root}
      onSubmit={(event) => {
        event.preventDefault();
        search(draft.trim());
      }}
    >
      <Input
        type="search"
        aria-label="Rezepte durchsuchen"
        placeholder="Rezepte, Zutaten, Tags …"
        value={draft}
        onChange={(event) => setDraft(event.target.value)}
      />
      <Button type="submit">
        <Search aria-hidden />
        Suchen
      </Button>
    </form>
  );
}
