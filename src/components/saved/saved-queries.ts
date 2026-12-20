import { queryOptions } from '@tanstack/react-query';
import { queryKeys } from '@/libs/query-keys';
import { getMemberRecipeState, listSavedRecipes } from '@/server/fns/saved';

/** The Merkliste's cards: the page lists them, the header counts them. */
export const savedRecipesQuery = queryOptions({ queryKey: queryKeys.savedRecipes, queryFn: () => listSavedRecipes() });

/** The signed-in account's Merkliste entry and Notiz for one recipe; null for visitors. */
export const memberRecipeStateQuery = (recipeId: string) =>
  queryOptions({ queryKey: queryKeys.memberRecipeState(recipeId), queryFn: () => getMemberRecipeState({ data: { recipeId } }) });
