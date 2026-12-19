import { useState } from 'react';
import { FormNotice } from '@/components/account/AccountPanel';
import { SubmitButton } from '@/components/account/SubmitButton';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { FormWithSchema, InputField } from '@/components/ui/tanstack-form';
import { nameOnlySchema } from '@/schemas/catalog-schema';
import styles from './NamedEntryForms.module.css';

/*
 * Create and rename for the author's name-only lists (categories, tags). A
 * refused save (a name already taken) shows its message in place.
 */

function errorText(error: unknown): string {
  return error instanceof Error ? error.message : 'Das hat gerade nicht geklappt. Versuch es gleich noch einmal.';
}

/** One field and "Anlegen"; the field empties after a successful save. */
export function CreateNamedForm({ label, onCreate }: { label: string; onCreate: (name: string) => Promise<void> }) {
  const [failure, setFailure] = useState<string | null>(null);
  // Remounting the form is how it empties after a save.
  const [round, setRound] = useState(0);

  return (
    <FormWithSchema
      key={round}
      className={styles.create}
      config={{
        schema: nameOnlySchema,
        defaultValues: { name: '' },
        onSubmit: async ({ name }) => {
          setFailure(null);
          try {
            await onCreate(name.trim());
          } catch (error) {
            setFailure(errorText(error));
            return;
          }
          setRound((n) => n + 1);
        },
      }}
    >
      <div className={styles.row}>
        <InputField
          name="name"
          label={label}
          autoComplete="off"
          className={styles.field}
        />
        <SubmitButton>Anlegen</SubmitButton>
      </div>
      {failure && <FormNotice tone="error">{failure}</FormNotice>}
    </FormWithSchema>
  );
}

/** A row's "Umbenennen" button with its dialog. */
export function RenameButton({ title, name, onRename }: { title: string; name: string; onRename: (name: string) => Promise<void> }) {
  const [open, setOpen] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        setFailure(null);
      }}
    >
      <Button
        size="sm"
        variant="ghost"
        onClick={() => setOpen(true)}
      >
        Umbenennen
      </Button>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
        </DialogHeader>
        <FormWithSchema
          config={{
            schema: nameOnlySchema,
            defaultValues: { name },
            onSubmit: async ({ name: next }) => {
              setFailure(null);
              try {
                await onRename(next.trim());
              } catch (error) {
                setFailure(errorText(error));
                return;
              }
              setOpen(false);
            },
          }}
        >
          <InputField
            name="name"
            label="Name"
            autoComplete="off"
          />
          {failure && <FormNotice tone="error">{failure}</FormNotice>}
          <DialogFooter>
            <SubmitButton>Speichern</SubmitButton>
          </DialogFooter>
        </FormWithSchema>
      </DialogContent>
    </Dialog>
  );
}
