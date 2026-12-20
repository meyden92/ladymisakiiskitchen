import { z } from 'zod';

/** A row id as server functions take it: any non-empty text (`crypto.randomUUID()` for own rows, better-auth's ids for accounts). */
export const idSchema = z.string().min(1);

export const idOnlySchema = z.object({ id: idSchema });

export const recipeIdSchema = z.object({ recipeId: idSchema });
