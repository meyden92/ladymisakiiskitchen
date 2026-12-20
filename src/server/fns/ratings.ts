import { createServerFn } from '@tanstack/react-start';
import { getRequestHeaders } from '@tanstack/react-start/server';
import { z } from 'zod';
import * as ratings from '@/db/queries/ratings';
import { getOptionalUser } from '@/libs/auth/guards';
import { STARS } from '@/libs/rating';
import { memberIdFromCtx } from '@/server/middleware/auth';
import { appMiddleware } from '@/server/server-fn';

const recipeIdSchema = z.object({ recipeId: z.string().min(1) });

/** The recipe's Durchschnittsbewertung, and the signed-in member's own Bewertung (null for visitors and the author). */
export const getRecipeRatingState = createServerFn({ method: 'GET' })
  .middleware(appMiddleware({ auth: 'none' }))
  .validator(recipeIdSchema)
  .handler(async ({ data }) => {
    const user = await getOptionalUser(getRequestHeaders());
    const [stats, own] = await Promise.all([
      ratings.getRatingStats(data.recipeId),
      user?.role === 'member' ? ratings.getOwnRating(user.id, data.recipeId) : null,
    ]);
    return { stats, own };
  });

export const setRating = createServerFn({ method: 'POST' })
  .middleware(appMiddleware({ auth: 'member' }))
  .validator(recipeIdSchema.extend({ stars: z.literal(STARS) }))
  .handler(({ data, context }) => ratings.setRating(memberIdFromCtx(context), data.recipeId, data.stars));

export const clearRating = createServerFn({ method: 'POST' })
  .middleware(appMiddleware({ auth: 'member' }))
  .validator(recipeIdSchema)
  .handler(({ data, context }) => ratings.clearRating(memberIdFromCtx(context), data.recipeId));
