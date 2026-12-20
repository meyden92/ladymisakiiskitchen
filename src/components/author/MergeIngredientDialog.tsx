import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { toast } from 'sonner';
import { FormNotice } from '@/components/account/AccountPanel';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { aisleLabel } from '@/libs/kitchen';
import { queryKeys } from '@/libs/query-keys';
import { mergeIngredients, suggestIngredients } from '@/server/fns/ingredients';
import styles from './MergeIngredientDialog.module.css';

type Ingredient = { id: string; name: string };

/**
 * Folds `source` into another ingredient the author picks by autocomplete:
 * `source` is deleted and its recipe ingredients move to the pick.
 */
export function MergeIngredientDialog({ source, onClose }: { source: Ingredient | null; onClose: () => void }) {
  return (
    <Dialog
      open={source !== null}
      onOpenChange={(open) => !open && onClose()}
    >
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Zusammenführen mit …</DialogTitle>
          {source && <DialogDescription>Wähl die Zutat, in der „{source.name}“ aufgehen soll.</DialogDescription>}
        </DialogHeader>
        {source && (
          <MergeSteps
            source={source}
            onDone={onClose}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}

function MergeSteps({ source, onDone }: { source: Ingredient; onDone: () => void }) {
  const queryClient = useQueryClient();
  const [q, setQ] = useState('');
  const [target, setTarget] = useState<Ingredient | null>(null);
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  const term = q.trim();
  const { data: suggestions = [] } = useQuery({
    queryKey: queryKeys.ingredients.suggest(term),
    queryFn: () => suggestIngredients({ data: { q: term } }),
    enabled: term !== '',
    placeholderData: keepPreviousData,
  });

  if (target) {
    return (
      <>
        <p className={styles.confirm}>
          „{source.name}“ wird gelöscht. Alle Rezeptzutaten gehen an „{target.name}“.
        </p>
        {failure && <FormNotice tone="error">{failure}</FormNotice>}
        <DialogFooter>
          <Button
            variant="outline"
            onClick={() => setTarget(null)}
          >
            Zurück
          </Button>
          <Button
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              setFailure(null);
              try {
                await mergeIngredients({ data: { keepId: target.id, removeId: source.id } });
              } catch (error) {
                setFailure(error instanceof Error ? error.message : 'Das hat gerade nicht geklappt. Versuch es gleich noch einmal.');
                setBusy(false);
                return;
              }
              await Promise.all([
                queryClient.invalidateQueries({ queryKey: queryKeys.ingredients.all }),
                queryClient.invalidateQueries({ queryKey: queryKeys.recipes.all }),
              ]);
              toast.success(`„${source.name}“ ist jetzt Teil von „${target.name}“.`);
              onDone();
            }}
          >
            Zusammenführen
          </Button>
        </DialogFooter>
      </>
    );
  }

  const choices = term === '' ? [] : suggestions.filter((suggestion) => suggestion.id !== source.id);
  return (
    <div className={styles.search}>
      <Label htmlFor="merge-search">Zutat suchen</Label>
      <Input
        id="merge-search"
        value={q}
        onChange={(event) => setQ(event.target.value)}
        autoComplete="off"
        autoFocus
      />
      {term !== '' && choices.length === 0 && <p className={styles.muted}>Keine passende Zutat.</p>}
      {choices.length > 0 && (
        <ul className={styles.list}>
          {choices.map((choice) => (
            <li key={choice.id}>
              <button
                type="button"
                className={styles.choice}
                onClick={() => setTarget(choice)}
              >
                <span>{choice.name}</span>
                <span className={styles.muted}>{aisleLabel(choice.aisle)}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
