import { queryOptions, useSuspenseQuery } from '@tanstack/react-query';
import { createFileRoute } from '@tanstack/react-router';
import { RecipeEditor } from '@/components/author/recipe-editor/RecipeEditor';
import { queryKeys } from '@/libs/query-keys';
import { getRecipeForEdit } from '@/server/fns/recipes';
import { loadEditorChoices, useEditorChoices } from './-editor-choices';

const recipeQuery = (id: string) =>
  queryOptions({ queryKey: queryKeys.recipes.edit(id), queryFn: () => getRecipeForEdit({ data: { id } }) });

export const Route = createFileRoute('/_author/verwaltung/rezepte/$id')({
  loader: ({ context, params }) =>
    Promise.all([context.queryClient.ensureQueryData(recipeQuery(params.id)), loadEditorChoices(context.queryClient)]),
  head: () => ({ meta: [{ title: 'Rezept bearbeiten | Verwaltung | JulsKitchen' }] }),
  component: EditRecipePage,
});

function EditRecipePage() {
  const { id } = Route.useParams();
  const { data: recipe } = useSuspenseQuery(recipeQuery(id));
  const { categories, knownTags } = useEditorChoices();
  return (
    <RecipeEditor
      // A different recipe is a different form.
      key={id}
      recipe={recipe}
      categories={categories}
      knownTags={knownTags}
    />
  );
}
