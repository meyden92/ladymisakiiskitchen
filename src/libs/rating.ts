/** Bewertung vocabulary shared by the schema, the server and the pages. Imported by the browser, so nothing server-only. */

export const STARS = [1, 2, 3, 4, 5] as const;
/** One Bewertung: whole stars from 1 to 5. */
export type Stars = (typeof STARS)[number];

/** A recipe's Durchschnittsbewertung with the number of Bewertungen behind it; recipes without any have none. */
export type RatingStats = { avg: number; count: number };

/** The stored `rating_avg` and `rating_count` as `RatingStats`, or null while there is no Bewertung. */
export function ratingStats(avg: number | null, count: number): RatingStats | null {
  return avg !== null && count > 0 ? { avg, count } : null;
}
