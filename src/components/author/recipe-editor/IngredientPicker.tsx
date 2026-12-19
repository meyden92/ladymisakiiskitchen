import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query';
import { useId, useState } from 'react';
import { toast } from 'sonner';
import { FormNotice } from '@/components/account/AccountPanel';
import { SubmitButton } from '@/components/account/SubmitButton';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { FormWithSchema, InputField, SelectField } from '@/components/ui/tanstack-form';
import { AISLES, aisleLabel } from '@/libs/kitchen';
import { queryKeys } from '@/libs/query-keys';
import { createIngredientInlineSchema } from '@/schemas/recipe-schema';
import { suggestIngredients } from '@/server/fns/ingredients';
import { createIngredientInline } from '@/server/fns/recipes';
import styles from './RecipeEditor.module.css';

export type PickedIngredient = { id: string; name: string };

const AISLE_OPTIONS = AISLES.map((aisle) => ({ value: aisle, label: aisleLabel(aisle) }));

/**
 * The ingredient of a recipe ingredient: an autocomplete over the catalogue
 * that offers to create the typed name when the catalogue does not know it.
 * Typing again clears the pick until a suggestion is chosen.
 */
export function IngredientPicker({
  value,
  onChange,
}: {
  value: PickedIngredient | null;
  onChange: (ingredient: PickedIngredient | null) => void;
}) {
  const listId = useId();
  const [text, setText] = useState(value?.name ?? '');
  const [open, setOpen] = useState(false);
  const [creating, setCreating] = useState<string | null>(null);
  const term = text.trim();
  const searching = open && value === null && term !== '';
  const { data: suggestions = [] } = useQuery({
    queryKey: queryKeys.ingredients.suggest(term),
    queryFn: () => suggestIngredients({ data: { q: term } }),
    enabled: searching,
    placeholderData: keepPreviousData,
  });
  const known = suggestions.some((suggestion) => suggestion.name.toLowerCase() === term.toLowerCase());

  const choose = (ingredient: PickedIngredient) => {
    onChange(ingredient);
    setText(ingredient.name);
    setOpen(false);
  };

  return (
    <div
      className={styles.picker}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false);
      }}
      onKeyDown={(event) => {
        if (event.key === 'Escape') setOpen(false);
      }}
    >
      <Input
        role="combobox"
        aria-label="Zutat"
        aria-expanded={searching}
        aria-controls={listId}
        aria-autocomplete="list"
        autoComplete="off"
        value={text}
        placeholder="Zutat suchen"
        onChange={(event) => {
          setText(event.target.value);
          setOpen(true);
          if (value) onChange(null);
        }}
      />
      {searching && (
        <ul
          id={listId}
          className={styles.suggestions}
        >
          {suggestions.map((suggestion) => (
            <li key={suggestion.id}>
              <button
                type="button"
                className={styles.suggestion}
                onClick={() => choose(suggestion)}
              >
                {suggestion.name}
              </button>
            </li>
          ))}
          {!known && (
            <li>
              <button
                type="button"
                className={styles.suggestion}
                onClick={() => setCreating(term)}
              >
                „{term}“ neu anlegen
              </button>
            </li>
          )}
        </ul>
      )}
      <CreateIngredientDialog
        name={creating}
        onClose={() => setCreating(null)}
        onCreated={(ingredient) => {
          setCreating(null);
          choose(ingredient);
        }}
      />
    </div>
  );
}

function CreateIngredientDialog({
  name,
  onClose,
  onCreated,
}: {
  name: string | null;
  onClose: () => void;
  onCreated: (ingredient: PickedIngredient) => void;
}) {
  const queryClient = useQueryClient();
  const [failure, setFailure] = useState<string | null>(null);

  return (
    <Dialog
      open={name !== null}
      onOpenChange={(open) => {
        if (open) return;
        setFailure(null);
        onClose();
      }}
    >
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Neue Zutat</DialogTitle>
        </DialogHeader>
        {name !== null && (
          <FormWithSchema
            config={{
              schema: createIngredientInlineSchema,
              defaultValues: { name },
              onSubmit: async (values) => {
                setFailure(null);
                const input = createIngredientInlineSchema.parse(values);
                try {
                  const { id } = await createIngredientInline({ data: input });
                  await queryClient.invalidateQueries({ queryKey: queryKeys.ingredients.all });
                  toast.success(`„${input.name}“ steht jetzt im Katalog.`);
                  onCreated({ id, name: input.name });
                } catch (error) {
                  setFailure(error instanceof Error ? error.message : 'Das hat gerade nicht geklappt. Versuch es gleich noch einmal.');
                }
              },
            }}
          >
            <InputField
              name="name"
              label="Name"
              autoComplete="off"
            />
            <SelectField
              name="aisle"
              label="Abteilung"
              placeholder="Abteilung wählen"
              options={AISLE_OPTIONS}
            />
            {failure && <FormNotice tone="error">{failure}</FormNotice>}
            <DialogFooter>
              <SubmitButton>Anlegen</SubmitButton>
            </DialogFooter>
          </FormWithSchema>
        )}
      </DialogContent>
    </Dialog>
  );
}
