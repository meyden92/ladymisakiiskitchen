import { useQueryClient, useSuspenseQuery } from '@tanstack/react-query';
import { createFileRoute } from '@tanstack/react-router';
import { useEffect, useId, useState } from 'react';
import { toast } from 'sonner';
import { ConfirmDeleteDialog } from '@/components/author/ConfirmDeleteDialog';
import { CreateNamedForm, RenameButton } from '@/components/author/NamedEntryForms';
import { categoriesQuery } from '@/components/recipe/recipe-queries';
import { Button, buttonVariants } from '@/components/ui/button';
import { SortableList } from '@/components/ui/sortable-list';
import { Spinner } from '@/components/ui/spinner';
import type { CategoryEntry } from '@/db/queries/taxonomy';
import { useHydrated } from '@/hooks/use-hydrated';
import { GENERIC_ERROR_MESSAGE } from '@/libs/errors';
import { IMAGE_REFUSED, IMAGE_TYPES, isAcceptedImage, squareImageUrl } from '@/libs/images';
import { postImage } from '@/libs/post-image';
import { queryKeys } from '@/libs/query-keys';
import { cn } from '@/libs/utils';
import { deleteCategory, removeCategoryImage, reorderCategories, saveCategory } from '@/server/fns/taxonomy';
import styles from './verwaltung.module.css';

export const Route = createFileRoute('/_author/verwaltung/kategorien')({
  loader: ({ context }) => context.queryClient.ensureQueryData(categoriesQuery),
  head: () => ({ meta: [{ title: 'Kategorien | Verwaltung | JulsKitchen' }] }),
  component: CategoriesPage,
});

function CategoriesPage() {
  const queryClient = useQueryClient();
  const { data } = useSuspenseQuery(categoriesQuery);
  // The order on screen; follows a drag at once, before the server has stored it.
  const [order, setOrder] = useState(data);
  useEffect(() => setOrder(data), [data]);
  // Recipes show their category, so their cached lists and pages change too.
  const refresh = () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: queryKeys.categories }),
      queryClient.invalidateQueries({ queryKey: queryKeys.recipes.all }),
    ]);

  return (
    <div className={styles.page}>
      <h1 className={styles.title}>Kategorien</h1>
      <CreateNamedForm
        label="Neue Kategorie"
        onCreate={async (name) => {
          await saveCategory({ data: { name } });
          await refresh();
        }}
      />
      <p className={styles.muted}>Zieh eine Kategorie am Griff, um die Reihenfolge zu ändern. So erscheinen sie auch im Filter.</p>
      <SortableList
        items={order}
        getId={(entry) => entry.id}
        getLabel={(entry) => entry.name}
        onReorder={async (next) => {
          setOrder(next);
          try {
            await reorderCategories({ data: { ids: next.map((entry) => entry.id) } });
          } catch (error) {
            toast.error(error instanceof Error ? error.message : 'Die Reihenfolge konnte nicht gespeichert werden.');
          }
          await refresh();
        }}
        renderItem={(entry, handle) => (
          <div className={styles.entry}>
            {handle}
            {entry.imageId ? (
              <img
                src={squareImageUrl(entry.imageId)}
                alt=""
                className={styles.categoryImage}
                loading="lazy"
                decoding="async"
              />
            ) : (
              <span
                className={styles.categoryImage}
                aria-hidden
              />
            )}
            <span className={styles.entryName}>{entry.name}</span>
            <span className={styles.muted}>{entry.slug}</span>
            <span className={styles.actions}>
              <CategoryImageActions
                entry={entry}
                onChange={refresh}
              />
              <RenameButton
                title="Kategorie umbenennen"
                name={entry.name}
                onRename={async (name) => {
                  await saveCategory({ data: { id: entry.id, name } });
                  await refresh();
                }}
              />
              <ConfirmDeleteDialog
                title={`„${entry.name}“ löschen?`}
                description="Das geht nur, solange kein Rezept in dieser Kategorie steht."
                onConfirm={async () => {
                  await deleteCategory({ data: { id: entry.id } });
                  await refresh();
                }}
              />
            </span>
          </div>
        )}
      />
    </div>
  );
}

const UPLOAD_FAILED = 'Das Bild konnte gerade nicht hochgeladen werden. Versuch es gleich noch einmal.';

/** Upload, replace or remove a category's Kategoriebild; the server cuts it square around its centre. */
function CategoryImageActions({ entry, onChange }: { entry: CategoryEntry; onChange: () => Promise<unknown> }) {
  const id = useId();
  const hydrated = useHydrated();
  const [busy, setBusy] = useState(false);
  const disabled = !hydrated || busy;

  const run = async (change: () => Promise<unknown>) => {
    setBusy(true);
    try {
      await change();
      await onChange();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : GENERIC_ERROR_MESSAGE);
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      {busy && <Spinner />}
      <input
        id={id}
        type="file"
        accept={IMAGE_TYPES.join(',')}
        aria-label={`Bild für „${entry.name}“ hochladen`}
        className={cn('sr-only', styles.fileInput)}
        disabled={disabled}
        onChange={(event) => {
          const file = event.target.files?.[0];
          // Cleared so picking the same file again fires `change` again.
          event.target.value = '';
          if (!file) return;
          if (!isAcceptedImage(file)) {
            toast.error(IMAGE_REFUSED);
            return;
          }
          void run(() => postImage(`/api/upload/category-image?id=${encodeURIComponent(entry.id)}`, file, UPLOAD_FAILED));
        }}
      />
      <label
        htmlFor={id}
        className={buttonVariants({ size: 'sm', variant: 'ghost' })}
        aria-disabled={disabled}
      >
        {entry.imageId ? 'Bild ändern' : 'Bild hochladen'}
      </label>
      {entry.imageId && (
        <Button
          size="sm"
          variant="ghost"
          disabled={disabled}
          aria-label={`Bild von „${entry.name}“ entfernen`}
          onClick={() => run(() => removeCategoryImage({ data: { id: entry.id } }))}
        >
          Bild entfernen
        </Button>
      )}
    </>
  );
}
