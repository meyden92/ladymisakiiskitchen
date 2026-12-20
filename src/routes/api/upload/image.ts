import { createFileRoute } from '@tanstack/react-router';
import { requireAuthor } from '@/libs/auth/guards';
import { readImageUpload, storeImage } from '@/libs/image-store';
import { imageUrl } from '@/libs/images';
import { enforceRateLimit } from '@/server/middleware/rate-limit';

const RATE_LIMIT = { scope: 'uploadImage', windowMs: 60_000, max: 60 };

/** Takes one photo (`readImageUpload`). Errors are thrown and answered by `errorMappingMiddleware`. */
async function handle(request: Request): Promise<Response> {
  await requireAuthor(request.headers);
  await enforceRateLimit(RATE_LIMIT);
  const stored = await storeImage(await readImageUpload(request));
  return Response.json({
    imageId: stored.imageId,
    width: stored.width,
    height: stored.height,
    urls: stored.variantWidths.map((width) => ({ width, url: imageUrl(stored.imageId, width) })),
  });
}

export const Route = createFileRoute('/api/upload/image')({
  server: { handlers: { POST: ({ request }) => handle(request) } },
});
