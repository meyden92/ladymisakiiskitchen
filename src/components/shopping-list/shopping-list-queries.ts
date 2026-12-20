import { queryOptions } from '@tanstack/react-query';
import { queryKeys } from '@/libs/query-keys';
import { getShoppingList } from '@/server/fns/shopping-list';

/** The member's Einkaufsliste: the page shows it, each Merkliste card reads whether its recipe is on it. */
export const shoppingListQuery = queryOptions({ queryKey: queryKeys.shoppingList, queryFn: () => getShoppingList() });
