import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { toast } from 'sonner';
import { FormNotice } from '@/components/account/AccountPanel';
import { SubmitButton } from '@/components/account/SubmitButton';
import { IngredientCombobox } from '@/components/ingredients/IngredientCombobox';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { FormWithSchema, InputField, SelectField } from '@/components/ui/tanstack-form';
import { AISLES, aisleLabel, type NamedIngredient } from '@/libs/kitchen';
import { queryKeys } from '@/libs/query-keys';
import { ingredientInputSchema } from '@/schemas/catalog-schema';
import { createIngredient } from '@/server/fns/ingredients';
import styles from './RecipeEditor.module.css';

/** Name and Abteilung only; the rest is filled in on the Zutaten page. */
const newIngredientSchema = ingredientInputSchema.pick({ name: true, aisle: true });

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
  value: NamedIngredient | null;
  onChange: (ingredient: NamedIngredient | null) => void;
}) {
  const [text, setText] = useState(value?.name ?? '');
  const [creating, setCreating] = useState<string | null>(null);

  const choose = (ingredient: NamedIngredient) => {
    onChange(ingredient);
    setText(ingredient.name);
  };

  return (
    <div className={styles.picker}>
      <IngredientCombobox
        label="Zutat"
        placeholder="Zutat suchen"
        text={text}
        searching={value === null}
        onTextChange={(next) => {
          setText(next);
          if (value) onChange(null);
        }}
        onPick={choose}
        onCreate={setCreating}
      />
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
  onCreated: (ingredient: NamedIngredient) => void;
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
              schema: newIngredientSchema,
              defaultValues: { name },
              onSubmit: async (values) => {
                setFailure(null);
                const input = newIngredientSchema.parse(values);
                try {
                  const { id } = await createIngredient({ data: { ...input, densityGPerMl: null, unitWeights: {}, per100g: null } });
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
