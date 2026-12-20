import { z } from 'zod';

/** The body every refused request carries (see `errorMappingMiddleware`), for a client that reads a route's response itself. */
export const errorBodySchema = z.object({ error: z.string() });
