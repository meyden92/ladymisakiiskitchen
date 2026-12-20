import { queryOptions } from '@tanstack/react-query';
import { queryKeys } from '@/libs/query-keys';
import type { RecipeSearch } from '@/schemas/recipe-search-schema';
import { listRecipes } from '@/server/fns/recipes';
import { listCategories, listTags } from '@/server/fns/taxonomy';

/** Published recipes matching `search`, one page of `limit` (24 when absent). The home page and `/rezepte` read through here. */
export const recipeListQuery = (input: { search: RecipeSearch; limit?: number }) =>
  queryOptions({ queryKey: queryKeys.recipes.list(input), queryFn: () => listRecipes({ data: input }) });

export type RecipeListResult = Awaited<ReturnType<typeof listRecipes>>;

export const categoriesQuery = queryOptions({ queryKey: queryKeys.categories, queryFn: () => listCategories() });
export const tagsQuery = queryOptions({ queryKey: queryKeys.tags, queryFn: () => listTags() });
