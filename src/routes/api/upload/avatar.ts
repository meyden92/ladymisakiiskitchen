import { createFileRoute } from '@tanstack/react-router';
import { replaceAvatar } from '@/db/queries/account';
import { requireMember } from '@/libs/auth/guards';
import { readImageUpload, storeSquareImage } from '@/libs/image-store';
import { enforceRateLimit } from '@/server/middleware/rate-limit';

const RATE_LIMIT = { scope: 'uploadAvatar', windowMs: 60_000, max: 10 };

/**
 * Takes one photo (`readImageUpload`) as the signed-in account's new
 * Profilbild, replacing the one it had. Errors are thrown and answered by
 * `errorMappingMiddleware`.
 */
async function handle(request: Request): Promise<Response> {
  const user = await requireMember(request.headers);
  await enforceRateLimit(RATE_LIMIT);
  const stored = await storeSquareImage(await readImageUpload(request));
  await replaceAvatar(user.id, stored.imageId);
  return Response.json({ avatarImageId: stored.imageId });
}

export const Route = createFileRoute('/api/upload/avatar')({
  server: { handlers: { POST: ({ request }) => handle(request) } },
});
