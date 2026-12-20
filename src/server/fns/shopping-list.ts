import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import * as shoppingList from '@/db/queries/shopping-list';
import { aggregateShoppingList } from '@/libs/kitchen';
import { shoppingItemTextSchema, shoppingServingsSchema } from '@/schemas/shopping-list-schema';
import { memberIdFromCtx, userIdFromCtx } from '@/server/middleware/auth';
import { appMiddleware } from '@/server/server-fn';

const recipeServingsSchema = z.object({ recipeId: z.string().min(1), servings: shoppingServingsSchema });
const itemIdSchema = z.object({ id: z.string().min(1) });

/** The member's Einkaufsliste: its recipes, the computed lines per Abteilung in walking order, and the own entries. */
export const getShoppingList = createServerFn({ method: 'GET' })
  .middleware(appMiddleware({ auth: 'member' }))
  .handler(async ({ context }) => {
    const { entries, checkedIngredientIds, items } = await shoppingList.getShoppingListData(userIdFromCtx(context));
    return {
      recipes: entries.map(({ recipe, servings }) => ({
        recipeId: recipe.id,
        slug: recipe.slug,
        title: recipe.title,
        servings,
        baseServings: recipe.baseServings,
      })),
      aisles: aggregateShoppingList(
        entries.map(({ recipe, servings }) => ({
          recipeId: recipe.id,
          baseServings: recipe.baseServings,
          servings,
          lines: recipe.groups.flatMap((group) => group.lines),
        })),
        checkedIngredientIds,
      ),
      customItems: items,
    };
  });

/** Only for recipes on the member's own Merkliste; a recipe already on the list gets the new Portionen. */
export const addRecipeToShoppingList = createServerFn({ method: 'POST' })
  .middleware(appMiddleware({ auth: 'member' }))
  .validator(recipeServingsSchema)
  .handler(({ data, context }) => shoppingList.addRecipe(memberIdFromCtx(context), data.recipeId, data.servings));

export const setShoppingListServings = createServerFn({ method: 'POST' })
  .middleware(appMiddleware({ auth: 'member' }))
  .validator(recipeServingsSchema)
  .handler(({ data, context }) => shoppingList.setServings(userIdFromCtx(context), data.recipeId, data.servings));

export const removeRecipeFromShoppingList = createServerFn({ method: 'POST' })
  .middleware(appMiddleware({ auth: 'member' }))
  .validator(z.object({ recipeId: z.string().min(1) }))
  .handler(({ data, context }) => shoppingList.removeRecipe(userIdFromCtx(context), data.recipeId));

/** Sets the tick of an ingredient's computed line to `checked`. */
export const toggleShoppingListLine = createServerFn({ method: 'POST' })
  .middleware(appMiddleware({ auth: 'member' }))
  .validator(z.object({ ingredientId: z.string().min(1), checked: z.boolean() }))
  .handler(({ data, context }) => shoppingList.setLineChecked(memberIdFromCtx(context), data.ingredientId, data.checked));

export const addShoppingListItem = createServerFn({ method: 'POST' })
  .middleware(appMiddleware({ auth: 'member' }))
  .validator(z.object({ text: shoppingItemTextSchema }))
  .handler(({ data, context }) => shoppingList.addItem(memberIdFromCtx(context), data.text));

/** Sets the tick of an own entry to `checked`. */
export const toggleShoppingListItem = createServerFn({ method: 'POST' })
  .middleware(appMiddleware({ auth: 'member' }))
  .validator(itemIdSchema.extend({ checked: z.boolean() }))
  .handler(({ data, context }) => shoppingList.setItemChecked(userIdFromCtx(context), data.id, data.checked));

export const deleteShoppingListItem = createServerFn({ method: 'POST' })
  .middleware(appMiddleware({ auth: 'member' }))
  .validator(itemIdSchema)
  .handler(({ data, context }) => shoppingList.deleteItem(userIdFromCtx(context), data.id));

export const clearShoppingList = createServerFn({ method: 'POST' })
  .middleware(appMiddleware({ auth: 'member' }))
  .validator(z.object({ onlyChecked: z.boolean() }))
  .handler(({ data, context }) => shoppingList.clear(userIdFromCtx(context), data));
