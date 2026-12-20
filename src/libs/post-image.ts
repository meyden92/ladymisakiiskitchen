import { errorBodySchema } from '@/schemas/error-body-schema';

export const UPLOAD_FAILED = 'Das Bild konnte gerade nicht hochgeladen werden. Versuch es gleich noch einmal.';

/**
 * Sends one photo as the multipart field `file` to an upload route
 * (`/api/upload/*`). Resolves with the route's JSON answer, or rejects with the
 * route's German message, or `failed` when there is none.
 */
export async function postImage(url: string, file: File, failed: string): Promise<unknown> {
  const body = new FormData();
  body.append('file', file);
  // A network failure rejects with the browser's own (English) text.
  const response = await fetch(url, { method: 'POST', body }).catch(() => {
    throw new Error(failed);
  });
  const json: unknown = await response.json().catch(() => null);
  if (!response.ok) throw new Error(errorBodySchema.safeParse(json).data?.error ?? failed);
  return json;
}
