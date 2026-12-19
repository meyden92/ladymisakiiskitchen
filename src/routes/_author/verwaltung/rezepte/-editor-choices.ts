import { type QueryClient, queryOptions, useSuspenseQuery } from '@tanstack/react-query';
import { queryKeys } from '@/libs/query-keys';
import { listCategories, listTags } from '@/server/fns/taxonomy';

/* The categories and tags both editor routes offer. */

const categoriesQuery = queryOptions({ queryKey: queryKeys.categories, queryFn: () => listCategories() });
const tagsQuery = queryOptions({ queryKey: queryKeys.tags, queryFn: () => listTags() });

export function loadEditorChoices(queryClient: QueryClient) {
  return Promise.all([queryClient.ensureQueryData(categoriesQuery), queryClient.ensureQueryData(tagsQuery)]);
}

export function useEditorChoices() {
  const { data: categories } = useSuspenseQuery(categoriesQuery);
  const { data: tags } = useSuspenseQuery(tagsQuery);
  return { categories, knownTags: tags.map((entry) => entry.name) };
}
