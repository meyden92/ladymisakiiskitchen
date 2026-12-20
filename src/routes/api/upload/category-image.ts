import { createFileRoute } from '@tanstack/react-router';
import { replaceCategoryImage } from '@/db/queries/taxonomy';
import { requireAuthor } from '@/libs/auth/guards';
import { UserFacingError } from '@/libs/errors';
import { readImageUpload, storeSquareImage } from '@/libs/image-store';
import { idSchema } from '@/schemas/id-schema';
import { enforceRateLimit } from '@/server/middleware/rate-limit';

const RATE_LIMIT = { scope: 'uploadCategoryImage', windowMs: 60_000, max: 30 };

/**
 * Takes one photo (`readImageUpload`) as the Kategoriebild of the category
 * `?id=`, replacing the one it had. Errors are thrown and answered by
 * `errorMappingMiddleware`.
 */
async function handle(request: Request): Promise<Response> {
  await requireAuthor(request.headers);
  await enforceRateLimit(RATE_LIMIT);
  const id = idSchema.safeParse(new URL(request.url).searchParams.get('id'));
  if (!id.success) throw new UserFacingError('Welche Kategorie? Die Angabe fehlt.', 400);
  const stored = await storeSquareImage(await readImageUpload(request));
  await replaceCategoryImage(id.data, stored.imageId);
  return Response.json({ imageId: stored.imageId });
}

export const Route = createFileRoute('/api/upload/category-image')({
  server: { handlers: { POST: ({ request }) => handle(request) } },
});
