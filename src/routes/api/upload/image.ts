import { createFileRoute } from '@tanstack/react-router';
import { getRequestIP } from '@tanstack/react-start/server';
import { checkRateLimit } from '@/libs/api/rate-limit';
import { requireAuthor } from '@/libs/auth/guards';
import { clientIp } from '@/libs/client-ip';
import { env } from '@/libs/env';
import { RateLimitError, UserFacingError } from '@/libs/errors';
import { storeImage } from '@/libs/image-store';
import { IMAGE_REFUSED, imageUrl, isAcceptedImage, MAX_IMAGE_BYTES } from '@/libs/images';

/** Room for the multipart boundaries and part headers around the file. */
const MULTIPART_OVERHEAD_BYTES = 64 * 1024;

const RATE_LIMIT = { windowMs: 60_000, max: 60 };

/** Same switch as the server functions' limiter: on in production (and the E2E stack) only. */
function enforceRateLimit(request: Request): void {
  if (env.NODE_ENV !== 'production') return;
  const ip = clientIp(request.headers, env.TRUSTED_PROXY_HOPS, getRequestIP());
  if (!ip) throw new Error('Unable to determine client IP for rate limiting');
  const result = checkRateLimit(`uploadImage:ip:${ip}`, RATE_LIMIT.windowMs, RATE_LIMIT.max);
  if (!result.allowed) throw new RateLimitError(result.retryAfterMs);
}

/**
 * Takes one photo as the multipart field `file`. The declared Content-Length
 * is checked before the body is read; the part's type and size only once
 * `formData()` has parsed it, and sharp then checks the real format. Errors
 * are thrown and answered by `errorMappingMiddleware`.
 */
async function handle(request: Request): Promise<Response> {
  await requireAuthor(request.headers);
  enforceRateLimit(request);
  const declared = Number(request.headers.get('content-length'));
  if (!declared || declared > MAX_IMAGE_BYTES + MULTIPART_OVERHEAD_BYTES) throw new UserFacingError(IMAGE_REFUSED, 413);

  const file = (await request.formData().catch(() => null))?.get('file');
  if (!(file instanceof File) || !isAcceptedImage(file)) throw new UserFacingError(IMAGE_REFUSED, 415);

  const stored = await storeImage(Buffer.from(await file.arrayBuffer()));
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
