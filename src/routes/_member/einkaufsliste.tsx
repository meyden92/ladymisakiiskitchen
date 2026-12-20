import { useQueryClient, useSuspenseQuery } from '@tanstack/react-query';
import { createFileRoute, Link } from '@tanstack/react-router';
import { Printer, ShoppingBasket, Trash2, X } from 'lucide-react';
import { type FormEvent, type ReactNode, useState } from 'react';
import { ServingsStepper } from '@/components/recipe/ServingsStepper';
import { shoppingListQuery } from '@/components/shopping-list/shopping-list-queries';
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@/components/ui/alert-dialog';
import { Button, buttonVariants } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from '@/components/ui/empty';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useAppMutation } from '@/hooks/use-app-mutation';
import { useHydrated } from '@/hooks/use-hydrated';
import { type Aisle, aisleLabel, formatQuantity, type ShoppingLine } from '@/libs/kitchen';
import { queryKeys } from '@/libs/query-keys';
import {
  addShoppingListItem,
  clearShoppingList,
  deleteShoppingListItem,
  type getShoppingList,
  removeRecipeFromShoppingList,
  setShoppingListServings,
  toggleShoppingListItem,
  toggleShoppingListLine,
} from '@/server/fns/shopping-list';
import styles from './einkaufsliste.module.css';

export const Route = createFileRoute('/_member/einkaufsliste')({
  head: () => ({ meta: [{ title: 'Einkaufsliste | JulsKitchen' }] }),
  loader: ({ context }) => context.queryClient.ensureQueryData(shoppingListQuery),
  component: ShoppingListPage,
});

type ShoppingList = Awaited<ReturnType<typeof getShoppingList>>;

/** `useAppMutation`'s `optimistic` for the list: `change` is shown at once while the server stores it. */
function useOptimisticList() {
  const queryClient = useQueryClient();
  return <TIn,>(change: (list: ShoppingList, variables: TIn) => ShoppingList) => ({
    queryKey: shoppingListQuery.queryKey,
    update: (variables: TIn) => queryClient.setQueryData(shoppingListQuery.queryKey, (old) => old && change(old, variables)),
  });
}

/** The member's Einkaufsliste: the chosen recipes, the computed lines per Abteilung in walking order, and the own entries. */
function ShoppingListPage() {
  const { data: list } = useSuspenseQuery(shoppingListQuery);
  const isEmpty = list.recipes.length === 0 && list.customItems.length === 0;
  const otherLines = list.aisles.find((group) => group.aisle === 'other')?.lines ?? [];

  return (
    <div className={styles.root}>
      <div className={styles.header}>
        <h1 className={styles.title}>Einkaufsliste</h1>
        {!isEmpty && (
          <Button
            variant="outline"
            className={styles.actionButton}
            data-print="hide"
            onClick={() => window.print()}
          >
            <Printer
              aria-hidden
              data-icon="inline-start"
            />
            Drucken
          </Button>
        )}
      </div>
      {isEmpty ? (
        <Empty>
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <ShoppingBasket aria-hidden />
            </EmptyMedia>
            <EmptyTitle>Deine Einkaufsliste ist leer</EmptyTitle>
            <EmptyDescription>
              Setz Rezepte von deiner Merkliste mit der Portionenzahl, die du brauchst, auf die Einkaufsliste.
            </EmptyDescription>
          </EmptyHeader>
          <EmptyContent>
            <Link
              to="/merkliste"
              className={buttonVariants()}
            >
              Zur Merkliste
            </Link>
          </EmptyContent>
        </Empty>
      ) : (
        <>
          {list.recipes.length > 0 && <RecipeChips recipes={list.recipes} />}
          {list.aisles
            .filter((group) => group.aisle !== 'other')
            .map((group) => (
              <AisleSection
                key={group.aisle}
                aisle={group.aisle}
              >
                {group.lines.map((line) => (
                  <IngredientLine
                    key={line.ingredientId}
                    line={line}
                  />
                ))}
              </AisleSection>
            ))}
        </>
      )}
      {/* Own entries go under „Sonstiges“, with the catalogue's ingredients of that Abteilung. */}
      <AisleSection
        aisle="other"
        after={<AddItemForm />}
      >
        {otherLines.map((line) => (
          <IngredientLine
            key={line.ingredientId}
            line={line}
          />
        ))}
        {list.customItems.map((item) => (
          <CustomItemLine
            key={item.id}
            item={item}
          />
        ))}
      </AisleSection>
      {!isEmpty && <ListActions list={list} />}
    </div>
  );
}

function RecipeChips({ recipes }: { recipes: ShoppingList['recipes'] }) {
  const optimistic = useOptimisticList();
  // The recipe page shows „Auf der Einkaufsliste (n Portionen)“ from the account's recipe state.
  const queryClient = useQueryClient();
  const syncRecipePage = (_: unknown, { recipeId }: { recipeId: string }) =>
    queryClient.invalidateQueries({ queryKey: queryKeys.memberRecipeState(recipeId) });
  const setServings = useAppMutation(setShoppingListServings, {
    onSuccess: syncRecipePage,
    optimistic: optimistic((list, { recipeId, servings }: { recipeId: string; servings: number }) => ({
      ...list,
      recipes: list.recipes.map((entry) => (entry.recipeId === recipeId ? { ...entry, servings } : entry)),
    })),
  });
  const remove = useAppMutation(removeRecipeFromShoppingList, { invalidates: [queryKeys.shoppingList], onSuccess: syncRecipePage });

  return (
    <section aria-labelledby="rezepte-auf-der-liste">
      <h2
        id="rezepte-auf-der-liste"
        className="sr-only"
      >
        Rezepte auf der Einkaufsliste
      </h2>
      <ul className={styles.chips}>
        {recipes.map((recipe) => (
          <li
            key={recipe.recipeId}
            className={styles.chip}
          >
            <Link
              to="/rezepte/$slug"
              params={{ slug: recipe.slug }}
              search={{ portionen: recipe.servings }}
              className={styles.chipTitle}
            >
              {recipe.title}
            </Link>
            {/* On paper the stepper is gone, so the servings travel as text. */}
            <span className={styles.chipServings}>{recipe.servings} Portionen</span>
            <ServingsStepper
              value={recipe.servings}
              onChange={(servings) => setServings.mutate({ recipeId: recipe.recipeId, servings })}
            />
            <Button
              variant="ghost"
              size="icon-lg"
              className={styles.iconButton}
              data-print="hide"
              aria-label={`Entfernen: ${recipe.title}`}
              disabled={remove.isPending}
              onClick={() => remove.mutate({ recipeId: recipe.recipeId })}
            >
              <X aria-hidden />
            </Button>
          </li>
        ))}
      </ul>
    </section>
  );
}

function AisleSection({ aisle, children, after }: { aisle: Aisle; children: ReactNode; after?: ReactNode }) {
  const id = `abteilung-${aisle}`;
  return (
    <section
      aria-labelledby={id}
      className={styles.aisle}
    >
      <h2
        id={id}
        className={styles.aisleTitle}
      >
        {aisleLabel(aisle)}
      </h2>
      <ul className={styles.lines}>{children}</ul>
      {after}
    </section>
  );
}

/** A tickable row: the whole row is the touch target, the box always visible. */
function CheckableLine({
  checked,
  onCheckedChange,
  text,
  amount,
  children,
}: {
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
  text: string;
  amount?: string;
  children?: ReactNode;
}) {
  return (
    <li
      className={styles.lineRow}
      data-checked={checked || undefined}
    >
      <Label className={styles.line}>
        <Checkbox
          checked={checked}
          onCheckedChange={onCheckedChange}
          className={styles.checkbox}
        />
        <span className={styles.lineText}>
          {text}
          {amount && (
            <>
              {' '}
              <span className={styles.amount}>{amount}</span>
            </>
          )}
        </span>
      </Label>
      {children}
    </li>
  );
}

function IngredientLine({ line }: { line: ShoppingLine }) {
  const optimistic = useOptimisticList();
  const toggle = useAppMutation(toggleShoppingListLine, {
    optimistic: optimistic((list, { ingredientId, checked }: { ingredientId: string; checked: boolean }) => ({
      ...list,
      aisles: list.aisles.map((group) => ({
        ...group,
        lines: group.lines.map((entry) => (entry.ingredientId === ingredientId ? { ...entry, checked } : entry)),
      })),
    })),
  });
  // A part without an amount („Salz nach Geschmack“) shows no amount.
  const amount = line.parts.map(formatQuantity).filter(Boolean).join(' + ');

  return (
    <CheckableLine
      checked={line.checked}
      text={line.name}
      amount={amount}
      onCheckedChange={(checked) => toggle.mutate({ ingredientId: line.ingredientId, checked })}
    />
  );
}

function CustomItemLine({ item }: { item: ShoppingList['customItems'][number] }) {
  const optimistic = useOptimisticList();
  const toggle = useAppMutation(toggleShoppingListItem, {
    optimistic: optimistic((list, { id, checked }: { id: string; checked: boolean }) => ({
      ...list,
      customItems: list.customItems.map((entry) => (entry.id === id ? { ...entry, checked } : entry)),
    })),
  });
  const remove = useAppMutation(deleteShoppingListItem, { invalidates: [queryKeys.shoppingList] });

  return (
    <CheckableLine
      checked={item.checked}
      text={item.text}
      onCheckedChange={(checked) => toggle.mutate({ id: item.id, checked })}
    >
      <Button
        variant="ghost"
        size="icon-lg"
        className={styles.iconButton}
        data-print="hide"
        aria-label={`Löschen: ${item.text}`}
        disabled={remove.isPending}
        onClick={() => remove.mutate({ id: item.id })}
      >
        <Trash2 aria-hidden />
      </Button>
    </CheckableLine>
  );
}

function AddItemForm() {
  const [text, setText] = useState('');
  // Before hydration a submit would be the browser's own GET with the entry in the URL.
  const hydrated = useHydrated();
  const add = useAppMutation(addShoppingListItem, { invalidates: [queryKeys.shoppingList], onSuccess: () => setText('') });

  function submit(event: FormEvent) {
    event.preventDefault();
    add.mutate({ text });
  }

  return (
    <form
      className={styles.addForm}
      data-print="hide"
      onSubmit={submit}
    >
      <Label htmlFor="eintrag">Eintrag hinzufügen</Label>
      <div className={styles.addRow}>
        <Input
          id="eintrag"
          value={text}
          onChange={(event) => setText(event.target.value)}
          placeholder="z. B. Spülmittel"
          className={styles.addInput}
          disabled={!hydrated}
        />
        <Button
          type="submit"
          className={styles.addButton}
          disabled={!hydrated || add.isPending || text.trim() === ''}
        >
          Hinzufügen
        </Button>
      </div>
    </form>
  );
}

function ListActions({ list }: { list: ShoppingList }) {
  const [confirming, setConfirming] = useState(false);
  const queryClient = useQueryClient();
  const anyChecked = list.aisles.some((group) => group.lines.some((line) => line.checked)) || list.customItems.some((item) => item.checked);
  const removeChecked = useAppMutation(clearShoppingList, { invalidates: [queryKeys.shoppingList] });
  const clearAll = useAppMutation(clearShoppingList, {
    invalidates: [queryKeys.shoppingList],
    onSuccess: () => {
      setConfirming(false);
      // Each recipe page shows whether its recipe is on the list.
      for (const recipe of list.recipes) queryClient.invalidateQueries({ queryKey: queryKeys.memberRecipeState(recipe.recipeId) });
    },
  });

  return (
    <div
      className={styles.listActions}
      data-print="hide"
    >
      <Button
        variant="outline"
        className={styles.actionButton}
        disabled={!anyChecked || removeChecked.isPending}
        onClick={() => removeChecked.mutate({ onlyChecked: true })}
      >
        Abgehakte entfernen
      </Button>
      <AlertDialog
        open={confirming}
        onOpenChange={setConfirming}
      >
        <AlertDialogTrigger
          render={
            <Button
              variant="ghost"
              className={styles.actionButton}
            />
          }
        >
          Liste leeren
        </AlertDialogTrigger>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Einkaufsliste leeren?</AlertDialogTitle>
            <AlertDialogDescription>
              Alle Rezepte, Häkchen und eigenen Einträge verschwinden von der Einkaufsliste. Deine Merkliste bleibt, wie sie ist.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Abbrechen</AlertDialogCancel>
            <Button
              variant="destructive"
              disabled={clearAll.isPending}
              onClick={() => clearAll.mutate({ onlyChecked: false })}
            >
              Liste leeren
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
