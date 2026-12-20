import { useQueryClient, useSuspenseQuery } from '@tanstack/react-query';
import { createFileRoute } from '@tanstack/react-router';
import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { ConfirmDeleteDialog } from '@/components/author/ConfirmDeleteDialog';
import { CreateNamedForm, RenameButton } from '@/components/author/NamedEntryForms';
import { categoriesQuery } from '@/components/recipe/recipe-queries';
import { SquareImagePicker } from '@/components/ui/SquareImagePicker';
import { SortableList } from '@/components/ui/sortable-list';
import { squareImageUrl } from '@/libs/images';
import { queryKeys } from '@/libs/query-keys';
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
            <div className={styles.actions}>
              <SquareImagePicker
                hasImage={entry.imageId !== null}
                uploadUrl={`/api/upload/category-image?id=${encodeURIComponent(entry.id)}`}
                onRemove={() => removeCategoryImage({ data: { id: entry.id } })}
                onChange={refresh}
                subject={entry.name}
                size="sm"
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
            </div>
          </div>
        )}
      />
    </div>
  );
}
