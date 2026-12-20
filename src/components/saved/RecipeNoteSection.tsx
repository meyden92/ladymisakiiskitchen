import { useSuspenseQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { SubmitButton } from '@/components/account/SubmitButton';
import { Button } from '@/components/ui/button';
import { FormWithSchema, TextareaField } from '@/components/ui/tanstack-form';
import { useAppMutation } from '@/hooks/use-app-mutation';
import { queryKeys } from '@/libs/query-keys';
import { noteFormSchema } from '@/schemas/note-schema';
import { deleteNote, upsertNote } from '@/server/fns/saved';
import styles from './RecipeNoteSection.module.css';
import { memberRecipeStateQuery } from './saved-queries';
import { useSignInFirst } from './use-sign-in-first';

/** „Deine Notiz“ on the recipe page: the member's private Notiz with its editor. A visitor is sent to sign in. */
export function RecipeNoteSection({ recipeId }: { recipeId: string }) {
  const { data: state } = useSuspenseQuery(memberRecipeStateQuery(recipeId));
  const [editing, setEditing] = useState(false);
  const signInFirst = useSignInFirst();
  const invalidates = [queryKeys.memberRecipeState(recipeId)];
  const save = useAppMutation(upsertNote, { invalidates, onSuccess: () => setEditing(false) });
  const remove = useAppMutation(deleteNote, { invalidates });
  const note = state?.note ?? null;

  return (
    <section
      aria-labelledby="deine-notiz"
      className={styles.root}
      data-print="hide"
    >
      <h2 id="deine-notiz">Deine Notiz</h2>
      {editing ? (
        <FormWithSchema
          config={{
            schema: noteFormSchema,
            defaultValues: { text: note ?? '' },
            onSubmit: (values) => save.mutateAsync({ recipeId, text: noteFormSchema.parse(values).text }),
          }}
        >
          <TextareaField
            name="text"
            label="Notiz"
            rows={5}
            description="Nur du siehst sie."
          />
          <div className={styles.actions}>
            <SubmitButton>Speichern</SubmitButton>
            <Button
              variant="ghost"
              onClick={() => setEditing(false)}
            >
              Abbrechen
            </Button>
          </div>
        </FormWithSchema>
      ) : note === null ? (
        <div className={styles.actions}>
          <Button
            variant="outline"
            onClick={() => (state ? setEditing(true) : signInFirst())}
          >
            Notiz hinzufügen
          </Button>
        </div>
      ) : (
        <>
          <p className={styles.text}>{note}</p>
          <div className={styles.actions}>
            <Button
              variant="outline"
              onClick={() => setEditing(true)}
            >
              Bearbeiten
            </Button>
            <Button
              variant="ghost"
              disabled={remove.isPending}
              onClick={() => remove.mutate({ recipeId })}
            >
              Löschen
            </Button>
          </div>
        </>
      )}
    </section>
  );
}
