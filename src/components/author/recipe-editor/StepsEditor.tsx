import { X } from 'lucide-react';
import { useId } from 'react';
import { ImageUpload } from '@/components/author/ImageUpload';
import { Button } from '@/components/ui/button';
import { SortableList } from '@/components/ui/sortable-list';
import { Textarea } from '@/components/ui/textarea';
import type { FormStep } from '@/schemas/recipe-schema';
import styles from './RecipeEditor.module.css';

export function newStep(): FormStep {
  return { key: crypto.randomUUID(), text: '', image: null };
}

/** The Zubereitungsschritte, each with an optional photo, sortable by drag and drop. */
export function StepsEditor({
  steps,
  title,
  onChange,
  onUploadingChange,
}: {
  steps: FormStep[];
  title: string;
  onChange: (steps: FormStep[]) => void;
  onUploadingChange: (uploading: boolean) => void;
}) {
  const headingId = useId();
  const update = (key: string, change: Partial<FormStep>) =>
    onChange(steps.map((step) => (step.key === key ? { ...step, ...change } : step)));

  return (
    <section
      aria-labelledby={headingId}
      className={styles.section}
    >
      <h2 id={headingId}>Zubereitung</h2>
      <SortableList
        items={steps}
        getId={(step) => step.key}
        getLabel={(step) => `Schritt ${steps.indexOf(step) + 1}`}
        onReorder={onChange}
        renderItem={(step, handle) => {
          const number = steps.indexOf(step) + 1;
          return (
            <div className={styles.stepRow}>
              {handle}
              <div className={styles.stepBody}>
                <Textarea
                  aria-label={`Schritt ${number}`}
                  rows={3}
                  value={step.text}
                  onChange={(event) => update(step.key, { text: event.target.value })}
                />
                <ImageUpload
                  label={`Foto zu Schritt ${number}`}
                  alt={title ? `${title}, Schritt ${number}` : `Schritt ${number}`}
                  value={step.image}
                  onChange={(image) => update(step.key, { image })}
                  onUploadingChange={onUploadingChange}
                />
              </div>
              <Button
                type="button"
                size="icon-sm"
                variant="ghost"
                aria-label={`Schritt ${number} entfernen`}
                onClick={() => onChange(steps.filter((candidate) => candidate.key !== step.key))}
              >
                <X />
              </Button>
            </div>
          );
        }}
      />
      <Button
        type="button"
        variant="secondary"
        className={styles.add}
        onClick={() => onChange([...steps, newStep()])}
      >
        Schritt hinzufügen
      </Button>
    </section>
  );
}
