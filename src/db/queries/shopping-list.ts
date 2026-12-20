import { and, asc, eq, notInArray } from 'drizzle-orm';
import { ForbiddenError } from '@/libs/errors';
import { type Db, db, type Tx } from '../client';
import { shoppingListCheck, shoppingListItem, shoppingListRecipe } from '../schema';
import { assertRecipePublished, getRecipeViewsByIds, type RecipeView } from './recipes';
import { isRecipeSaved } from './saved';

/**
 * An account's Einkaufsliste. Recipes set back to draft stay stored with their
 * Portionen but are left out until they are published again. A tick lives only
 * as long as its ingredient has a line: reading the list drops the others, so a
 * later recipe with that ingredient does not arrive already ticked.
 */

export type ShoppingListItem = { id: string; text: string; checked: boolean };

export type ShoppingListData = {
  /** The published recipes on the list, first added first. */
  entries: { recipe: RecipeView; servings: number }[];
  checkedIngredientIds: Set<string>;
  items: ShoppingListItem[];
};

export async function getShoppingListData(userId: string, handle: Db | Tx = db): Promise<ShoppingListData> {
  const [rows, checks, items] = await Promise.all([
    handle
      .select({ recipeId: shoppingListRecipe.recipeId, servings: shoppingListRecipe.servings })
      .from(shoppingListRecipe)
      .where(eq(shoppingListRecipe.userId, userId))
      .orderBy(asc(shoppingListRecipe.addedAt), asc(shoppingListRecipe.recipeId)),
    handle.select({ lineKey: shoppingListCheck.lineKey }).from(shoppingListCheck).where(eq(shoppingListCheck.userId, userId)),
    handle
      .select({ id: shoppingListItem.id, text: shoppingListItem.text, checked: shoppingListItem.checked })
      .from(shoppingListItem)
      .where(eq(shoppingListItem.userId, userId))
      .orderBy(asc(shoppingListItem.createdAt), asc(shoppingListItem.id)),
  ]);
  const servingsById = new Map(rows.map((row) => [row.recipeId, row.servings]));
  const views = await getRecipeViewsByIds([...servingsById.keys()], handle);
  const entries = views.flatMap((view) => {
    const servings = servingsById.get(view.id);
    return servings === undefined ? [] : [{ recipe: view, servings }];
  });
  const lineKeys = new Set(
    entries.flatMap(({ recipe }) => recipe.groups.flatMap((group) => group.lines.map((line) => line.ingredient.id))),
  );
  const checkedIngredientIds = new Set(checks.map((check) => check.lineKey).filter((key) => lineKeys.has(key)));
  if (checkedIngredientIds.size < checks.length) {
    await handle
      .delete(shoppingListCheck)
      .where(and(eq(shoppingListCheck.userId, userId), notInArray(shoppingListCheck.lineKey, [...lineKeys])));
  }
  return { entries, checkedIngredientIds, items };
}

/** The Portionen a recipe is on the account's Einkaufsliste with; null when it is not on it. */
export async function getShoppingListServings(userId: string, recipeId: string, handle: Db | Tx = db): Promise<number | null> {
  const [row] = await handle
    .select({ servings: shoppingListRecipe.servings })
    .from(shoppingListRecipe)
    .where(and(eq(shoppingListRecipe.userId, userId), eq(shoppingListRecipe.recipeId, recipeId)));
  return row?.servings ?? null;
}

/** Puts a recipe from the account's Merkliste on the Einkaufsliste; a recipe already on it gets the new Portionen. */
export async function addRecipe(userId: string, recipeId: string, servings: number, handle: Db | Tx = db): Promise<void> {
  await handle.transaction(async (tx) => {
    await assertRecipePublished(recipeId, 'Dieses Rezept kannst du nicht auf die Einkaufsliste setzen.', tx);
    if (!(await isRecipeSaved(userId, recipeId, tx))) {
      throw new ForbiddenError('Auf die Einkaufsliste kommen nur Rezepte von deiner Merkliste.');
    }
    await tx
      .insert(shoppingListRecipe)
      .values({ userId, recipeId, servings })
      .onConflictDoUpdate({ target: [shoppingListRecipe.userId, shoppingListRecipe.recipeId], set: { servings } });
  });
}

export async function setServings(userId: string, recipeId: string, servings: number, handle: Db | Tx = db): Promise<void> {
  await handle
    .update(shoppingListRecipe)
    .set({ servings })
    .where(and(eq(shoppingListRecipe.userId, userId), eq(shoppingListRecipe.recipeId, recipeId)));
}

export async function removeRecipe(userId: string, recipeId: string, handle: Db | Tx = db): Promise<void> {
  await handle.delete(shoppingListRecipe).where(and(eq(shoppingListRecipe.userId, userId), eq(shoppingListRecipe.recipeId, recipeId)));
}

/** Ticks or unticks the computed line of an ingredient. Setting a state, not flipping it, so quick repeated taps cannot cross. */
export async function setLineChecked(userId: string, ingredientId: string, checked: boolean, handle: Db | Tx = db): Promise<void> {
  if (checked) {
    await handle.insert(shoppingListCheck).values({ userId, lineKey: ingredientId }).onConflictDoNothing();
    return;
  }
  await handle.delete(shoppingListCheck).where(and(eq(shoppingListCheck.userId, userId), eq(shoppingListCheck.lineKey, ingredientId)));
}

export async function addItem(userId: string, text: string, handle: Db | Tx = db): Promise<void> {
  await handle.insert(shoppingListItem).values({ id: crypto.randomUUID(), userId, text });
}

export async function setItemChecked(userId: string, id: string, checked: boolean, handle: Db | Tx = db): Promise<void> {
  await handle
    .update(shoppingListItem)
    .set({ checked })
    .where(and(eq(shoppingListItem.userId, userId), eq(shoppingListItem.id, id)));
}

export async function deleteItem(userId: string, id: string, handle: Db | Tx = db): Promise<void> {
  await handle.delete(shoppingListItem).where(and(eq(shoppingListItem.userId, userId), eq(shoppingListItem.id, id)));
}

/**
 * `onlyChecked` removes the ticked own entries and every tick; the recipes
 * stay, they are not tickable. Otherwise the whole Einkaufsliste is emptied.
 */
export async function clear(userId: string, { onlyChecked }: { onlyChecked: boolean }, handle: Db | Tx = db): Promise<void> {
  await handle.transaction(async (tx) => {
    await tx.delete(shoppingListCheck).where(eq(shoppingListCheck.userId, userId));
    if (onlyChecked) {
      await tx.delete(shoppingListItem).where(and(eq(shoppingListItem.userId, userId), eq(shoppingListItem.checked, true)));
      return;
    }
    await tx.delete(shoppingListItem).where(eq(shoppingListItem.userId, userId));
    await tx.delete(shoppingListRecipe).where(eq(shoppingListRecipe.userId, userId));
  });
}
