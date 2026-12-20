import { createServerFn } from '@tanstack/react-start';
import { getRequestHeaders } from '@tanstack/react-start/server';
import { z } from 'zod';
import * as saved from '@/db/queries/saved';
import { getShoppingListServings } from '@/db/queries/shopping-list';
import { getOptionalUser } from '@/libs/auth/guards';
import { noteFormSchema } from '@/schemas/note-schema';
import { memberIdFromCtx, userIdFromCtx } from '@/server/middleware/auth';
import { appMiddleware } from '@/server/server-fn';

const recipeIdSchema = z.object({ recipeId: z.string().min(1) });

/** Whether the signed-in member has the recipe on the Merkliste and the Einkaufsliste, and their Notiz; null for visitors and the author. */
export const getMemberRecipeState = createServerFn({ method: 'GET' })
  .middleware(appMiddleware({ auth: 'none' }))
  .validator(recipeIdSchema)
  .handler(async ({ data }) => {
    const user = await getOptionalUser(getRequestHeaders());
    if (user?.role !== 'member') return null;
    const [isSaved, note, shoppingListServings] = await Promise.all([
      saved.isRecipeSaved(user.id, data.recipeId),
      saved.getNote(user.id, data.recipeId),
      getShoppingListServings(user.id, data.recipeId),
    ]);
    return { saved: isSaved, note, onShoppingList: shoppingListServings === null ? null : { servings: shoppingListServings } };
  });

export const saveRecipeForLater = createServerFn({ method: 'POST' })
  .middleware(appMiddleware({ auth: 'member' }))
  .validator(recipeIdSchema)
  .handler(({ data, context }) => saved.addSavedRecipe(memberIdFromCtx(context), data.recipeId));

export const removeSavedRecipe = createServerFn({ method: 'POST' })
  .middleware(appMiddleware({ auth: 'member' }))
  .validator(recipeIdSchema)
  .handler(({ data, context }) => saved.removeSavedRecipe(userIdFromCtx(context), data.recipeId));

/** The Merkliste's cards; the author has none. */
export const listSavedRecipes = createServerFn({ method: 'GET' })
  .middleware(appMiddleware({ auth: 'member' }))
  .handler(({ context }) => saved.listSavedRecipeCards(userIdFromCtx(context)));

export const upsertNote = createServerFn({ method: 'POST' })
  .middleware(appMiddleware({ auth: 'member' }))
  .validator(recipeIdSchema.extend(noteFormSchema.shape))
  .handler(({ data, context }) => saved.upsertNote(memberIdFromCtx(context), data.recipeId, data.text));

export const deleteNote = createServerFn({ method: 'POST' })
  .middleware(appMiddleware({ auth: 'member' }))
  .validator(recipeIdSchema)
  .handler(({ data, context }) => saved.deleteNote(userIdFromCtx(context), data.recipeId));
