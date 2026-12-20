import { queryOptions } from '@tanstack/react-query';
import { queryKeys } from '@/libs/query-keys';
import { getMemberRecipeState, listSavedRecipes } from '@/server/fns/saved';

/** The Merkliste's cards: the page lists them, the header counts them. */
export const savedRecipesQuery = queryOptions({ queryKey: queryKeys.savedRecipes, queryFn: () => listSavedRecipes() });

/** The signed-in member's Merkliste entry and Notiz for one recipe; null for visitors and the author. */
export const memberRecipeStateQuery = (recipeId: string) =>
  queryOptions({ queryKey: queryKeys.memberRecipeState(recipeId), queryFn: () => getMemberRecipeState({ data: { recipeId } }) });
