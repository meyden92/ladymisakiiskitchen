import { type QueryClient, useSuspenseQuery } from '@tanstack/react-query';
import { categoriesQuery, tagsQuery } from '@/components/recipe/recipe-queries';

/* The categories and tags both editor routes offer. */

export function loadEditorChoices(queryClient: QueryClient) {
  return Promise.all([queryClient.ensureQueryData(categoriesQuery), queryClient.ensureQueryData(tagsQuery)]);
}

export function useEditorChoices() {
  const { data: categories } = useSuspenseQuery(categoriesQuery);
  const { data: tags } = useSuspenseQuery(tagsQuery);
  return { categories, knownTags: tags.map((entry) => entry.name) };
}
