import { useForm, useStore } from '@tanstack/react-form';
import { useQueryClient } from '@tanstack/react-query';
import { Link, useBlocker, useNavigate } from '@tanstack/react-router';
import { type ReactNode, useCallback, useId, useRef, useState } from 'react';
import { toast } from 'sonner';
import { FormNotice } from '@/components/account/AccountPanel';
import { ConfirmDeleteDialog } from '@/components/author/ConfirmDeleteDialog';
import { ImageUpload } from '@/components/author/ImageUpload';
import { RecipeStatusBadge } from '@/components/author/RecipeStatusBadge';
import {
  AlertDialog,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Button, buttonVariants } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { TagChipInput } from '@/components/ui/TagChipInput';
import { Textarea } from '@/components/ui/textarea';
import type { RecipeView } from '@/db/queries/recipes';
import type { TaxonomyEntry } from '@/db/queries/taxonomy';
import { useHydrated } from '@/hooks/use-hydrated';
import { queryKeys } from '@/libs/query-keys';
import { DIFFICULTIES, type Difficulty, difficultyLabel, FALLBACK_RECIPE_SLUG } from '@/libs/recipe';
import { slugify } from '@/libs/slug';
import { formatDecimalInput } from '@/schemas/catalog-schema';
import { type RecipeFormValues, recipeFormSchema } from '@/schemas/recipe-schema';
import { deleteRecipe, publishRecipe, saveRecipe, unpublishRecipe } from '@/server/fns/recipes';
import { IngredientGroupsEditor, newGroup } from './IngredientGroupsEditor';
import styles from './RecipeEditor.module.css';
import { StepsEditor } from './StepsEditor';

const DIFFICULTY_OPTIONS = DIFFICULTIES.map((difficulty) => ({ value: difficulty, label: difficultyLabel(difficulty) }));

const FAILED = 'Das hat gerade nicht geklappt. Versuch es gleich noch einmal.';

function minutesText(minutes: number | null): string {
  return minutes === null ? '' : String(minutes);
}

function formValues(recipe: RecipeView | null): RecipeFormValues {
  if (!recipe) {
    return {
      title: '',
      slug: '',
      summary: '',
      cover: null,
      baseServings: '',
      prepMinutes: '',
      cookMinutes: '',
      restMinutes: '',
      difficulty: '',
      categoryId: '',
      tags: [],
      groups: [newGroup()],
      steps: [],
    };
  }
  return {
    title: recipe.title,
    slug: recipe.slug,
    summary: recipe.summary,
    cover: recipe.cover,
    baseServings: String(recipe.baseServings),
    prepMinutes: minutesText(recipe.prepMinutes),
    cookMinutes: minutesText(recipe.cookMinutes),
    restMinutes: minutesText(recipe.restMinutes),
    difficulty: recipe.difficulty,
    categoryId: recipe.category.id,
    tags: recipe.tags.map((tag) => tag.name),
    groups: recipe.groups.map((group) => ({
      key: group.id,
      name: group.name ?? '',
      lines: group.lines.map((line) => ({
        key: line.id,
        amount: formatDecimalInput(line.quantity?.amount),
        unit: line.quantity?.unit ?? '',
        ingredient: { id: line.ingredient.id, name: line.ingredient.name },
        note: line.note ?? '',
      })),
    })),
    steps: recipe.steps.map((step) => ({ key: step.id, text: step.text, image: step.image })),
  };
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : FAILED;
}

/** A labelled control; `children` gets the id to put on the control. */
function Field({ label, hint, children }: { label: string; hint?: string; children: (id: string) => ReactNode }) {
  const id = useId();
  return (
    <div className={styles.field}>
      <Label htmlFor={id}>{label}</Label>
      {children(id)}
      {hint && <p className={styles.hint}>{hint}</p>}
    </div>
  );
}

/**
 * The author's recipe editor, for a new recipe (`recipe` null) or a stored
 * one. Saving stores the whole recipe; "Veröffentlichen" saves first. Leaving
 * with unsaved changes asks first.
 */
export function RecipeEditor({
  recipe,
  categories,
  knownTags,
}: {
  recipe: RecipeView | null;
  categories: TaxonomyEntry[];
  knownTags: string[];
}) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const hydrated = useHydrated();
  const [failures, setFailures] = useState<string[]>([]);
  const [initial] = useState(() => formValues(recipe));
  /** The values as last stored, to tell unsaved changes apart. */
  const saved = useRef(JSON.stringify(initial));
  /** Set before navigating away on purpose (after saving a new recipe, after deleting). */
  const leaving = useRef(false);
  const publishAfterSave = useRef(false);

  const form = useForm({
    defaultValues: initial,
    onSubmit: async ({ value }) => {
      setFailures([]);
      const parsed = recipeFormSchema.safeParse(value);
      if (!parsed.success) {
        setFailures([...new Set(parsed.error.issues.map((issue) => issue.message))]);
        return;
      }
      let stored: { id: string; slug: string };
      try {
        stored = await saveRecipe({ data: { ...parsed.data, id: recipe?.id } });
      } catch (error) {
        setFailures([errorMessage(error)]);
        return;
      }
      form.setFieldValue('slug', stored.slug);
      saved.current = JSON.stringify(form.state.values);
      toast.success('Gespeichert.');
      let publishFailure: string | null = null;
      if (publishAfterSave.current) {
        try {
          await publishRecipe({ data: { id: stored.id } });
        } catch (error) {
          publishFailure = errorMessage(error);
        }
      }
      await queryClient.invalidateQueries({ queryKey: queryKeys.recipes.all });
      if (recipe) {
        if (publishFailure) setFailures([publishFailure]);
        return;
      }
      if (publishFailure) toast.error(publishFailure);
      leaving.current = true;
      await navigate({ to: '/verwaltung/rezepte/$id', params: { id: stored.id } });
    },
  });

  const unsaved = () => !leaving.current && JSON.stringify(form.state.values) !== saved.current;
  const blocker = useBlocker({ shouldBlockFn: unsaved, enableBeforeUnload: unsaved, withResolver: true });
  const title = useStore(form.store, (state) => state.values.title);
  const submitting = useStore(form.store, (state) => state.isSubmitting);
  // Photos still uploading; saving now would store the recipe without them.
  const [uploads, setUploads] = useState(0);
  const trackUpload = useCallback((uploading: boolean) => setUploads((count) => count + (uploading ? 1 : -1)), []);
  const busy = submitting || uploads > 0;

  const submit = (publish: boolean) => {
    publishAfterSave.current = publish;
    void form.handleSubmit();
  };

  const unpublish = async () => {
    if (!recipe) return;
    setFailures([]);
    try {
      await unpublishRecipe({ data: { id: recipe.id } });
    } catch (error) {
      setFailures([errorMessage(error)]);
      return;
    }
    await queryClient.invalidateQueries({ queryKey: queryKeys.recipes.all });
  };

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        submit(false);
      }}
    >
      {/* Disabled until hydration, like every form: earlier input would be lost. */}
      <fieldset
        className={styles.fieldset}
        disabled={!hydrated}
      >
        <div className={styles.header}>
          <h1 className={styles.title}>{recipe ? 'Rezept bearbeiten' : 'Neues Rezept'}</h1>
          {recipe && <RecipeStatusBadge status={recipe.status} />}
        </div>

        <section className={styles.section}>
          <div className={styles.columns}>
            <form.Field name="title">
              {(field) => (
                <Field label="Titel">
                  {(id) => (
                    <Input
                      id={id}
                      value={field.state.value}
                      onChange={(event) => field.handleChange(event.target.value)}
                    />
                  )}
                </Field>
              )}
            </form.Field>
            <form.Field name="slug">
              {(field) => (
                <Field
                  label="Slug"
                  hint="Die Adresse unter /rezepte/. Leer lassen für den Vorschlag aus dem Titel."
                >
                  {(id) => (
                    <Input
                      id={id}
                      value={field.state.value}
                      placeholder={slugify(title) || FALLBACK_RECIPE_SLUG}
                      onChange={(event) => field.handleChange(event.target.value)}
                    />
                  )}
                </Field>
              )}
            </form.Field>
          </div>
          <form.Field name="summary">
            {(field) => (
              <Field label="Kurzbeschreibung">
                {(id) => (
                  <Textarea
                    id={id}
                    rows={3}
                    value={field.state.value}
                    onChange={(event) => field.handleChange(event.target.value)}
                  />
                )}
              </Field>
            )}
          </form.Field>
          <form.Field name="cover">
            {(field) => (
              <ImageUpload
                label="Titelfoto"
                alt={title || 'Titelfoto'}
                value={field.state.value}
                onChange={field.handleChange}
                onUploadingChange={trackUpload}
              />
            )}
          </form.Field>
          <div className={styles.grid}>
            {(
              [
                ['baseServings', 'Grundportionenzahl'],
                ['prepMinutes', 'Arbeitszeit in Minuten'],
                ['cookMinutes', 'Koch-/Backzeit in Minuten'],
                ['restMinutes', 'Ruhezeit in Minuten (optional)'],
              ] as const
            ).map(([name, label]) => (
              <form.Field
                key={name}
                name={name}
              >
                {(field) => (
                  <Field label={label}>
                    {(id) => (
                      <Input
                        id={id}
                        inputMode="numeric"
                        value={field.state.value}
                        onChange={(event) => field.handleChange(event.target.value)}
                      />
                    )}
                  </Field>
                )}
              </form.Field>
            ))}
          </div>
          <div className={styles.columns}>
            <form.Field name="difficulty">
              {(field) => (
                <ChoiceField
                  label="Schwierigkeit"
                  placeholder="Schwierigkeit wählen"
                  options={DIFFICULTY_OPTIONS}
                  value={field.state.value}
                  // as: the options are exactly DIFFICULTIES
                  onChange={(value) => field.handleChange(value as Difficulty)}
                />
              )}
            </form.Field>
            <form.Field name="categoryId">
              {(field) => (
                <ChoiceField
                  label="Kategorie"
                  placeholder="Kategorie wählen"
                  options={categories.map((entry) => ({ value: entry.id, label: entry.name }))}
                  value={field.state.value}
                  onChange={field.handleChange}
                />
              )}
            </form.Field>
          </div>
          <form.Field name="tags">
            {(field) => (
              <div className={styles.field}>
                <span className={styles.label}>Tags</span>
                <TagChipInput
                  tags={field.state.value}
                  suggestions={knownTags}
                  onChange={field.handleChange}
                />
                <p className={styles.hint}>Neue Tags werden beim Speichern angelegt.</p>
              </div>
            )}
          </form.Field>
        </section>

        <form.Field name="groups">
          {(field) => (
            <IngredientGroupsEditor
              groups={field.state.value}
              onChange={field.handleChange}
            />
          )}
        </form.Field>

        <form.Field name="steps">
          {(field) => (
            <StepsEditor
              steps={field.state.value}
              title={title}
              onChange={field.handleChange}
              onUploadingChange={trackUpload}
            />
          )}
        </form.Field>

        {failures.map((failure) => (
          <FormNotice
            key={failure}
            tone="error"
          >
            {failure}
          </FormNotice>
        ))}

        <div className={styles.actions}>
          <Button
            type="submit"
            disabled={busy}
          >
            {recipe?.status === 'published' ? 'Speichern' : 'Als Entwurf speichern'}
          </Button>
          {recipe?.status === 'published' ? (
            <Button
              type="button"
              variant="secondary"
              disabled={submitting}
              onClick={unpublish}
            >
              Zurück auf Entwurf
            </Button>
          ) : (
            <Button
              type="button"
              variant="secondary"
              disabled={busy}
              onClick={() => submit(true)}
            >
              Veröffentlichen
            </Button>
          )}
          {recipe && (
            <Link
              to="/rezepte/$slug"
              params={{ slug: recipe.slug }}
              target="_blank"
              className={buttonVariants({ variant: 'outline' })}
            >
              Vorschau
            </Link>
          )}
          {recipe && (
            <span className={styles.delete}>
              <ConfirmDeleteDialog
                title={`„${recipe.title}“ löschen?`}
                description="Das Rezept und seine Fotos verschwinden endgültig."
                onConfirm={async () => {
                  await deleteRecipe({ data: { id: recipe.id } });
                  leaving.current = true;
                  // Only marked stale: refetching this page's own query would retry a 404.
                  await queryClient.invalidateQueries({ queryKey: queryKeys.recipes.all, refetchType: 'none' });
                  toast.success(`„${recipe.title}“ ist gelöscht.`);
                  await navigate({ to: '/verwaltung' });
                }}
              />
            </span>
          )}
        </div>
      </fieldset>

      <AlertDialog open={blocker.status === 'blocked'}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Ungespeicherte Änderungen verwerfen?</AlertDialogTitle>
            <AlertDialogDescription>Du hast Änderungen an diesem Rezept noch nicht gespeichert.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => blocker.reset?.()}
            >
              Weiter bearbeiten
            </Button>
            <Button
              type="button"
              variant="destructive"
              onClick={() => blocker.proceed?.()}
            >
              Verwerfen
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </form>
  );
}

function ChoiceField({
  label,
  placeholder,
  options,
  value,
  onChange,
}: {
  label: string;
  placeholder: string;
  options: { value: string; label: string }[];
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <div className={styles.field}>
      <span className={styles.label}>{label}</span>
      <Select
        value={value || null}
        items={options}
        onValueChange={(next) => {
          if (next !== null) onChange(next);
        }}
      >
        <SelectTrigger aria-label={label}>
          <SelectValue placeholder={placeholder} />
        </SelectTrigger>
        <SelectContent>
          {options.map((option) => (
            <SelectItem
              key={option.value}
              value={option.value}
            >
              {option.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}
