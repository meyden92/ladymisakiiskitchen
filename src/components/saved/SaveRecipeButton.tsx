import { useQueryClient, useSuspenseQuery } from '@tanstack/react-query';
import { Bookmark, BookmarkCheck } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useAppMutation } from '@/hooks/use-app-mutation';
import { queryKeys } from '@/libs/query-keys';
import { removeSavedRecipe, saveRecipeForLater } from '@/server/fns/saved';
import { memberRecipeStateQuery } from './saved-queries';
import { useSignInFirst } from './use-sign-in-first';

/**
 * „Merken“ / „Gemerkt“ in the recipe's head: toggles the Merkliste entry,
 * shown at once while the server stores it. A visitor is sent to sign in.
 */
export function SaveRecipeButton({ recipeId, className }: { recipeId: string; className?: string }) {
  const stateQuery = memberRecipeStateQuery(recipeId);
  const { data: state } = useSuspenseQuery(stateQuery);
  const queryClient = useQueryClient();
  const signInFirst = useSignInFirst();
  const showSaved = (saved: boolean) => ({
    queryKey: stateQuery.queryKey,
    update: () => queryClient.setQueryData(stateQuery.queryKey, (old) => old && { ...old, saved }),
  });
  const invalidates = [queryKeys.savedRecipes];
  const save = useAppMutation(saveRecipeForLater, { invalidates, optimistic: showSaved(true) });
  const remove = useAppMutation(removeSavedRecipe, { invalidates, optimistic: showSaved(false) });
  const saved = state?.saved ?? false;

  function toggle() {
    if (!state) {
      signInFirst();
      return;
    }
    (saved ? remove : save).mutate({ recipeId });
  }

  const Icon = saved ? BookmarkCheck : Bookmark;
  return (
    <Button
      variant={saved ? 'secondary' : 'outline'}
      className={className}
      aria-pressed={saved}
      onClick={toggle}
    >
      <Icon
        aria-hidden
        data-icon="inline-start"
      />
      {saved ? 'Gemerkt' : 'Merken'}
    </Button>
  );
}
