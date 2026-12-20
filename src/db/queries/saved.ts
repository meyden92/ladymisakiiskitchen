import { and, desc, eq, inArray, sql } from 'drizzle-orm';
import { type Db, db, type Tx } from '../client';
import { recipe, recipeNote, savedRecipe } from '../schema';
import { assertRecipePublished, type RecipeCard, selectRecipeCards } from './recipes';

/** Merkliste and Notizen of a member. Entries for recipes set back to draft stay stored and reappear when published again. */

/** Puts a published recipe on the member's Merkliste; saving it twice changes nothing. */
export async function addSavedRecipe(userId: string, recipeId: string, handle: Db | Tx = db): Promise<void> {
  await handle.transaction(async (tx) => {
    await assertRecipePublished(recipeId, 'Dieses Rezept kannst du nicht merken.', tx);
    await tx.insert(savedRecipe).values({ userId, recipeId }).onConflictDoNothing();
  });
}

export async function removeSavedRecipe(userId: string, recipeId: string, handle: Db | Tx = db): Promise<void> {
  await handle.delete(savedRecipe).where(and(eq(savedRecipe.userId, userId), eq(savedRecipe.recipeId, recipeId)));
}

export async function isRecipeSaved(userId: string, recipeId: string, handle: Db | Tx = db): Promise<boolean> {
  const [row] = await handle
    .select({ recipeId: savedRecipe.recipeId })
    .from(savedRecipe)
    .where(and(eq(savedRecipe.userId, userId), eq(savedRecipe.recipeId, recipeId)));
  return row !== undefined;
}

/** The published recipes on the member's Merkliste, last saved first. */
export function listSavedRecipeCards(userId: string, handle: Db | Tx = db): Promise<RecipeCard[]> {
  const isOwnEntry = eq(savedRecipe.userId, userId);
  return selectRecipeCards(
    {
      where: and(
        eq(recipe.status, 'published'),
        inArray(recipe.id, handle.select({ id: savedRecipe.recipeId }).from(savedRecipe).where(isOwnEntry)),
      ),
      orderBy: [
        desc(sql`(select ${savedRecipe.createdAt} from ${savedRecipe} where ${isOwnEntry} and ${savedRecipe.recipeId} = ${recipe.id})`),
        desc(recipe.id),
      ],
    },
    handle,
  );
}

export async function getNote(userId: string, recipeId: string, handle: Db | Tx = db): Promise<string | null> {
  const [row] = await handle
    .select({ text: recipeNote.text })
    .from(recipeNote)
    .where(and(eq(recipeNote.userId, userId), eq(recipeNote.recipeId, recipeId)));
  return row?.text ?? null;
}

/** Writes the member's Notiz on a published recipe; an empty text deletes it. */
export async function upsertNote(userId: string, recipeId: string, text: string, handle: Db | Tx = db): Promise<void> {
  if (text === '') return deleteNote(userId, recipeId, handle);
  await handle.transaction(async (tx) => {
    await assertRecipePublished(recipeId, 'Zu diesem Rezept kannst du keine Notiz schreiben.', tx);
    await tx
      .insert(recipeNote)
      .values({ userId, recipeId, text })
      .onConflictDoUpdate({ target: [recipeNote.userId, recipeNote.recipeId], set: { text, updatedAt: new Date() } });
  });
}

export async function deleteNote(userId: string, recipeId: string, handle: Db | Tx = db): Promise<void> {
  await handle.delete(recipeNote).where(and(eq(recipeNote.userId, userId), eq(recipeNote.recipeId, recipeId)));
}
