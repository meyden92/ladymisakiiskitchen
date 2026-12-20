import { useQueryClient, useSuspenseQuery } from '@tanstack/react-query';
import { createFileRoute } from '@tanstack/react-router';
import { ConfirmDeleteDialog } from '@/components/author/ConfirmDeleteDialog';
import { CreateNamedForm, RenameButton } from '@/components/author/NamedEntryForms';
import { tagsQuery } from '@/components/recipe/recipe-queries';
import { queryKeys } from '@/libs/query-keys';
import { deleteTag, saveTag } from '@/server/fns/taxonomy';
import styles from './verwaltung.module.css';

export const Route = createFileRoute('/_author/verwaltung/tags')({
  loader: ({ context }) => context.queryClient.ensureQueryData(tagsQuery),
  head: () => ({ meta: [{ title: 'Tags | Verwaltung | JulsKitchen' }] }),
  component: TagsPage,
});

function TagsPage() {
  const queryClient = useQueryClient();
  const { data } = useSuspenseQuery(tagsQuery);
  // Recipes show their tags, so their cached lists and pages change too.
  const refresh = () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: queryKeys.tags }),
      queryClient.invalidateQueries({ queryKey: queryKeys.recipes.all }),
    ]);

  return (
    <div className={styles.page}>
      <h1 className={styles.title}>Tags</h1>
      <CreateNamedForm
        label="Neuer Tag"
        onCreate={async (name) => {
          await saveTag({ data: { name } });
          await refresh();
        }}
      />
      {data.length === 0 ? (
        <p className={styles.muted}>Noch keine Tags.</p>
      ) : (
        <ul className={styles.entries}>
          {data.map((entry) => (
            <li
              key={entry.id}
              className={styles.entry}
            >
              <span className={styles.entryName}>{entry.name}</span>
              <span className={styles.muted}>{entry.slug}</span>
              <span className={styles.actions}>
                <RenameButton
                  title="Tag umbenennen"
                  name={entry.name}
                  onRename={async (name) => {
                    await saveTag({ data: { id: entry.id, name } });
                    await refresh();
                  }}
                />
                <ConfirmDeleteDialog
                  title={`„${entry.name}“ löschen?`}
                  description="Der Tag verschwindet auch aus allen Rezepten, die ihn tragen."
                  onConfirm={async () => {
                    await deleteTag({ data: { id: entry.id } });
                    await refresh();
                  }}
                />
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
