import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { toast } from 'sonner';
import { FormNotice } from '@/components/account/AccountPanel';
import { SubmitButton } from '@/components/account/SubmitButton';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { FormWithSchema, InputField, SelectField } from '@/components/ui/tanstack-form';
import { AISLES, aisleLabel, COUNT_UNITS, type IngredientFacts } from '@/libs/kitchen';
import { queryKeys } from '@/libs/query-keys';
import { type IngredientFormValues, ingredientFormSchema } from '@/schemas/catalog-schema';
import { createIngredient, getIngredient, updateIngredient } from '@/server/fns/ingredients';
import styles from './IngredientDialog.module.css';

/** Which ingredient the dialog edits: a new one, or an existing one by id. */
export type IngredientDialogTarget = { kind: 'new' } | { kind: 'edit'; id: string };

const AISLE_OPTIONS = AISLES.map((aisle) => ({ value: aisle, label: aisleLabel(aisle) }));

/** A stored number as the author types it: German decimal comma, no grouping; empty when unknown. */
function decimalText(value: number | null | undefined): string {
  return value == null ? '' : value.toLocaleString('de-DE', { useGrouping: false, maximumFractionDigits: 3 });
}

function formValues(facts: IngredientFacts | null): Partial<IngredientFormValues> {
  return {
    name: facts?.name ?? '',
    aisle: facts?.aisle,
    densityGPerMl: decimalText(facts?.densityGPerMl),
    unitWeights: Object.fromEntries(
      COUNT_UNITS.map((unit) => [unit, decimalText(facts?.unitWeights[unit])]),
    ) as IngredientFormValues['unitWeights'], // as: fromEntries loses the key union; COUNT_UNITS is the single source
    kcal: decimalText(facts?.per100g?.kcal),
    protein: decimalText(facts?.per100g?.protein),
    fat: decimalText(facts?.per100g?.fat),
    carbs: decimalText(facts?.per100g?.carbs),
  };
}

/** Creates or edits a catalogue ingredient: name, aisle, conversions and nutrition per 100 g. */
export function IngredientDialog({ target, onClose }: { target: IngredientDialogTarget | null; onClose: () => void }) {
  return (
    <Dialog
      open={target !== null}
      onOpenChange={(open) => !open && onClose()}
    >
      <DialogContent size="lg">
        <DialogHeader>
          <DialogTitle>{target?.kind === 'edit' ? 'Zutat bearbeiten' : 'Neue Zutat'}</DialogTitle>
        </DialogHeader>
        {target?.kind === 'new' && (
          <IngredientForm
            facts={null}
            onSaved={onClose}
          />
        )}
        {target?.kind === 'edit' && (
          <EditIngredientForm
            id={target.id}
            onSaved={onClose}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}

function EditIngredientForm({ id, onSaved }: { id: string; onSaved: () => void }) {
  const { data, error } = useQuery({ queryKey: queryKeys.ingredients.detail(id), queryFn: () => getIngredient({ data: { id } }) });
  if (error) return <FormNotice tone="error">{error.message}</FormNotice>;
  if (!data) return <p className={styles.loading}>Zutat lädt …</p>;
  return (
    <IngredientForm
      facts={data}
      onSaved={onSaved}
    />
  );
}

function IngredientForm({ facts, onSaved }: { facts: IngredientFacts | null; onSaved: () => void }) {
  const queryClient = useQueryClient();
  const [failure, setFailure] = useState<string | null>(null);

  return (
    <FormWithSchema
      config={{
        schema: ingredientFormSchema,
        defaultValues: formValues(facts),
        onSubmit: async (values) => {
          setFailure(null);
          // The form hands over its raw text; parsing turns it into numbers.
          const input = ingredientFormSchema.parse(values);
          try {
            if (facts) await updateIngredient({ data: { id: facts.id, ...input } });
            else await createIngredient({ data: input });
          } catch (error) {
            setFailure(error instanceof Error ? error.message : 'Das hat gerade nicht geklappt. Versuch es gleich noch einmal.');
            return;
          }
          await queryClient.invalidateQueries({ queryKey: queryKeys.ingredients.all });
          toast.success(`„${input.name}“ ist gespeichert.`);
          onSaved();
        },
      }}
    >
      <div className={styles.columns}>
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
      </div>
      <fieldset className={styles.group}>
        <legend>Umrechnungen</legend>
        <p className={styles.hint}>Leer lassen, was du nicht weißt.</p>
        <div className={styles.grid}>
          <InputField
            name="densityGPerMl"
            label="Dichte in g/ml"
            inputMode="decimal"
          />
          {COUNT_UNITS.map((unit) => (
            <InputField
              key={unit}
              name={`unitWeights.${unit}`}
              label={`Gramm pro ${unit}`}
              inputMode="decimal"
            />
          ))}
        </div>
      </fieldset>
      <fieldset className={styles.group}>
        <legend>Nährwerte pro 100 g</legend>
        <p className={styles.hint}>Alle vier oder keinen.</p>
        <div className={styles.grid}>
          <InputField
            name="kcal"
            label="Kalorien in kcal"
            inputMode="decimal"
          />
          <InputField
            name="protein"
            label="Eiweiß in g"
            inputMode="decimal"
          />
          <InputField
            name="fat"
            label="Fett in g"
            inputMode="decimal"
          />
          <InputField
            name="carbs"
            label="Kohlenhydrate in g"
            inputMode="decimal"
          />
        </div>
      </fieldset>
      {failure && <FormNotice tone="error">{failure}</FormNotice>}
      <DialogFooter>
        <SubmitButton>Speichern</SubmitButton>
      </DialogFooter>
    </FormWithSchema>
  );
}
