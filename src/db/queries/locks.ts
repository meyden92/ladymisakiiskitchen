import { sql } from 'drizzle-orm';
import type { Tx } from '../client';

/** Any fixed key, unique among the app's advisory locks. */
const RATING_STATS_LOCK = 9_000_001;

/**
 * Serialises every transaction that ends in a Bewertung statistics recompute,
 * which rewrites every recipe row, or that rewrites the search documents of
 * several recipes (`refreshSearchDocuments`). Taken as the transaction's first statement,
 * before any recipe row lock, so two such transactions never wait on each other
 * in opposite order. Re-entrant within a transaction; released at its end.
 */
export async function lockRatingStats(tx: Tx): Promise<void> {
  await tx.execute(sql`select pg_advisory_xact_lock(${RATING_STATS_LOCK})`);
}
