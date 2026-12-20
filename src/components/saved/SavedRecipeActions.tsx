import { useSuspenseQuery } from '@tanstack/react-query';
import { ShoppingListButton } from '@/components/shopping-list/ShoppingListButton';
import { shoppingListQuery } from '@/components/shopping-list/shopping-list-queries';

/** The slot on each Merkliste card: „Auf die Einkaufsliste“, starting at the Grundportionenzahl. */
export function SavedRecipeActions({ recipeId, baseServings }: { recipeId: string; baseServings: number }) {
  const { data: list } = useSuspenseQuery(shoppingListQuery);
  const entry = list.recipes.find((recipe) => recipe.recipeId === recipeId);
  return (
    <ShoppingListButton
      recipeId={recipeId}
      servings={baseServings}
      onShoppingList={entry ? { servings: entry.servings } : null}
    />
  );
}
