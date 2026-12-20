import { ShoppingBasket } from 'lucide-react';
import { useState } from 'react';
import { ServingsStepper } from '@/components/recipe/ServingsStepper';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { useAppMutation } from '@/hooks/use-app-mutation';
import { queryKeys } from '@/libs/query-keys';
import { servingsLabel } from '@/libs/recipe';
import { cn } from '@/libs/utils';
import { addRecipeToShoppingList } from '@/server/fns/shopping-list';
import styles from './ShoppingListButton.module.css';

/**
 * „Auf die Einkaufsliste“ for a saved recipe: a dialog to choose the
 * Portionen, starting at `servings`, or at the Portionen the recipe is
 * already on the list with.
 */
export function ShoppingListButton({
  recipeId,
  servings,
  onShoppingList,
  className,
}: {
  recipeId: string;
  servings: number;
  onShoppingList: { servings: number } | null;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const [chosen, setChosen] = useState(servings);
  // The recipe page reads `onShoppingList` from the account's recipe state, the Merkliste from the list.
  const add = useAppMutation(addRecipeToShoppingList, {
    invalidates: [queryKeys.shoppingList, queryKeys.memberRecipeState(recipeId)],
    onSuccess: () => setOpen(false),
  });

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (next) setChosen(onShoppingList?.servings ?? servings);
        setOpen(next);
      }}
    >
      <DialogTrigger
        render={
          <Button
            variant={onShoppingList ? 'secondary' : 'outline'}
            className={cn(styles.trigger, className)}
          />
        }
      >
        <ShoppingBasket
          aria-hidden
          data-icon="inline-start"
        />
        {onShoppingList ? `Auf der Einkaufsliste (${servingsLabel(onShoppingList.servings)})` : 'Auf die Einkaufsliste'}
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Auf die Einkaufsliste</DialogTitle>
          <DialogDescription>Für wie viele Portionen willst du einkaufen?</DialogDescription>
        </DialogHeader>
        <div className={styles.stepper}>
          <ServingsStepper
            value={chosen}
            onChange={setChosen}
          />
        </div>
        <DialogFooter>
          <DialogClose render={<Button variant="ghost" />}>Abbrechen</DialogClose>
          <Button
            disabled={add.isPending}
            onClick={() => add.mutate({ recipeId, servings: chosen })}
          >
            Übernehmen
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
