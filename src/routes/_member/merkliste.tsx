import { useQueryClient, useSuspenseQuery } from '@tanstack/react-query';
import { createFileRoute } from '@tanstack/react-router';
import { Bookmark } from 'lucide-react';
import { RecipeCard } from '@/components/recipe/RecipeCard';
import { SavedRecipeActions } from '@/components/saved/SavedRecipeActions';
import { savedRecipesQuery } from '@/components/saved/saved-queries';
import { Button, buttonVariants } from '@/components/ui/button';
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from '@/components/ui/empty';
import { useAppMutation } from '@/hooks/use-app-mutation';
import { queryKeys } from '@/libs/query-keys';
import { removeSavedRecipe } from '@/server/fns/saved';
import styles from './merkliste.module.css';

export const Route = createFileRoute('/_member/merkliste')({
  head: () => ({ meta: [{ title: 'Merkliste | JulsKitchen' }] }),
  loader: ({ context }) => context.queryClient.ensureQueryData(savedRecipesQuery),
  component: SavedRecipesPage,
});

/** The member's Merkliste: the saved, published recipes, last saved first. */
function SavedRecipesPage() {
  const { data: cards } = useSuspenseQuery(savedRecipesQuery);
  const queryClient = useQueryClient();
  const remove = useAppMutation(removeSavedRecipe, {
    invalidates: [queryKeys.savedRecipes],
    // The recipe page reads its „Gemerkt“ from here.
    onSuccess: (_, { recipeId }) => queryClient.invalidateQueries({ queryKey: queryKeys.memberRecipeState(recipeId) }),
  });

  return (
    <div className={styles.root}>
      <h1 className={styles.title}>Merkliste</h1>
      {cards.length === 0 ? (
        <Empty>
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <Bookmark aria-hidden />
            </EmptyMedia>
            <EmptyTitle>Deine Merkliste ist leer</EmptyTitle>
            <EmptyDescription>Merk dir Rezepte, die du nachkochen möchtest.</EmptyDescription>
          </EmptyHeader>
          <EmptyContent>
            {/* A plain link: the recipe list arrives with #10. */}
            <a
              href="/rezepte"
              className={buttonVariants()}
            >
              Zu den Rezepten
            </a>
          </EmptyContent>
        </Empty>
      ) : (
        <ul className={styles.cards}>
          {cards.map((card) => (
            <li
              key={card.id}
              className={styles.entry}
            >
              <RecipeCard card={card} />
              <div className={styles.actions}>
                <SavedRecipeActions
                  recipeId={card.id}
                  baseServings={card.baseServings}
                />
                <Button
                  variant="ghost"
                  className={styles.action}
                  aria-label={`Entfernen: ${card.title}`}
                  disabled={remove.isPending}
                  onClick={() => remove.mutate({ recipeId: card.id })}
                >
                  Entfernen
                </Button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
