import { createFileRoute } from '@tanstack/react-router';
import { RecipeEditor } from '@/components/author/recipe-editor/RecipeEditor';
import { loadEditorChoices, useEditorChoices } from './-editor-choices';

export const Route = createFileRoute('/_author/verwaltung/rezepte/neu')({
  loader: ({ context }) => loadEditorChoices(context.queryClient),
  head: () => ({ meta: [{ title: 'Neues Rezept | Verwaltung | JulsKitchen' }] }),
  component: NewRecipePage,
});

function NewRecipePage() {
  const { categories, knownTags } = useEditorChoices();
  return (
    <RecipeEditor
      recipe={null}
      categories={categories}
      knownTags={knownTags}
    />
  );
}
