import { and, eq, sql } from 'drizzle-orm';
import { ForbiddenError } from '@/libs/errors';
import { weightedRating } from '@/libs/kitchen';
import { type RatingStats, ratingStats, type Stars } from '@/libs/rating';
import { registerRecipeJsonLdExtras } from '@/libs/recipe-json-ld';
import { type Db, db, type Tx } from '../client';
import { rating, recipe } from '../schema';
import { registerAfterAccountDeleted } from './auth';
import { lockRatingStats } from './locks';
import { registerAfterRecipeStatusChanged } from './recipes';

/**
 * Bewertungen and the statistics they feed. Importing this module registers
 * its hooks (statistics, JSON-LD), so the server entry imports it before the
 * first request.
 */

/**
 * Recomputes `rating_count` and `rating_avg` of every recipe from `rating`,
 * then `popularity_score` of every published recipe with `weightedRating`
 * against the mean of all Bewertungen of published recipes (0 without any).
 * The lock makes concurrent writers wait, so each recompute reads the
 * Bewertungen the previous one committed; callers take it first thing in
 * their transaction already (see `lockRatingStats`).
 */
export async function recomputeRatingStats(tx: Tx): Promise<void> {
  await lockRatingStats(tx);
  await tx.update(recipe).set({
    ratingCount: sql`(select count(*) from ${rating} where ${rating.recipeId} = ${recipe.id})`,
    ratingAvg: sql`(select avg(${rating.stars}) from ${rating} where ${rating.recipeId} = ${recipe.id})`,
  });

  const isPublished = eq(recipe.status, 'published');
  const [mean] = await tx
    .select({ value: sql<number>`coalesce(avg(${rating.stars}), 0)`.mapWith(Number) })
    .from(rating)
    .innerJoin(recipe, and(eq(recipe.id, rating.recipeId), isPublished));
  const globalMean = mean?.value ?? 0;
  const published = await tx.select({ id: recipe.id, avg: recipe.ratingAvg, count: recipe.ratingCount }).from(recipe).where(isPublished);
  if (published.length === 0) return;
  const scores = published.map((row) => ({ id: row.id, score: weightedRating(row.avg ?? globalMean, row.count, globalMean) }));
  await tx.execute(sql`
    update ${recipe} set popularity_score = s.score
    from json_to_recordset(${JSON.stringify(scores)}::json) as s(id text, score numeric)
    where ${recipe.id} = s.id`);
}

/** Bewertungen go only to published recipes. */
async function assertPublished(recipeId: string, tx: Tx): Promise<void> {
  const [row] = await tx.select({ status: recipe.status }).from(recipe).where(eq(recipe.id, recipeId));
  if (row?.status !== 'published') throw new ForbiddenError('Dieses Rezept kannst du nicht bewerten.');
}

/** Sets or changes the member's Bewertung of a published recipe. */
export async function setRating(userId: string, recipeId: string, stars: Stars, handle: Db | Tx = db): Promise<void> {
  await handle.transaction(async (tx) => {
    await lockRatingStats(tx);
    await assertPublished(recipeId, tx);
    await tx
      .insert(rating)
      .values({ userId, recipeId, stars })
      .onConflictDoUpdate({ target: [rating.userId, rating.recipeId], set: { stars, updatedAt: new Date() } });
    await recomputeRatingStats(tx);
  });
}

/** Withdraws the member's Bewertung of a published recipe; nothing happens without one. */
export async function clearRating(userId: string, recipeId: string, handle: Db | Tx = db): Promise<void> {
  await handle.transaction(async (tx) => {
    await lockRatingStats(tx);
    await assertPublished(recipeId, tx);
    await tx.delete(rating).where(and(eq(rating.userId, userId), eq(rating.recipeId, recipeId)));
    await recomputeRatingStats(tx);
  });
}

export async function getOwnRating(userId: string, recipeId: string, handle: Db | Tx = db): Promise<Stars | null> {
  const [row] = await handle
    .select({ stars: rating.stars })
    .from(rating)
    .where(and(eq(rating.userId, userId), eq(rating.recipeId, recipeId)));
  return row?.stars ?? null;
}

/** The recipe's stored Durchschnittsbewertung, or null without Bewertungen. */
export async function getRatingStats(recipeId: string, handle: Db | Tx = db): Promise<RatingStats | null> {
  const [row] = await handle.select({ avg: recipe.ratingAvg, count: recipe.ratingCount }).from(recipe).where(eq(recipe.id, recipeId));
  return row ? ratingStats(row.avg, row.count) : null;
}

// A deletion takes the account's Bewertungen with it by cascade.
registerAfterAccountDeleted((tx) => recomputeRatingStats(tx));
// The global mean counts only published recipes, so publishing, unpublishing and deleting shift every score.
registerAfterRecipeStatusChanged((tx) => recomputeRatingStats(tx));
registerRecipeJsonLdExtras(async (view) => {
  const stats = await getRatingStats(view.id);
  return stats
    ? { aggregateRating: { '@type': 'AggregateRating', ratingValue: stats.avg, ratingCount: stats.count, bestRating: 5, worstRating: 1 } }
    : {};
});
