import { createMiddleware } from '@tanstack/react-start';
import { ZodError } from 'zod';
import { ForbiddenError, RateLimitError, UnauthorizedError, UserFacingError } from '@/libs/errors';

type ErrorPayload = {
  error: string;
  code: 'UNAUTHORIZED' | 'FORBIDDEN' | 'VALIDATION_FAILED' | 'RATE_LIMITED';
  details?: unknown;
};

function payloadFor(err: unknown): { status: number; body: ErrorPayload; headers?: Record<string, string> } | null {
  if (err instanceof UnauthorizedError) {
    return { status: 401, body: { error: err.message, code: 'UNAUTHORIZED' } };
  }
  if (err instanceof ForbiddenError) {
    return { status: 403, body: { error: err.message, code: 'FORBIDDEN' } };
  }
  if (err instanceof ZodError) {
    return { status: 400, body: { error: 'Die Eingabe ist ungültig.', code: 'VALIDATION_FAILED', details: err.issues } };
  }
  // The message is written for whoever typed the input, so it goes back as-is.
  if (err instanceof UserFacingError) {
    return { status: err.status, body: { error: err.message, code: 'VALIDATION_FAILED' } };
  }
  if (err instanceof RateLimitError) {
    return {
      status: 429,
      body: { error: err.message, code: 'RATE_LIMITED' },
      headers: { 'Retry-After': String(Math.ceil(err.retryAfterMs / 1000)) },
    };
  }
  return null;
}

export const errorMappingMiddleware = createMiddleware({ type: 'request' }).server(async ({ next, request }) => {
  try {
    return await next();
  } catch (err) {
    const mapped = payloadFor(err);
    if (!mapped) throw err;
    const { pathname } = new URL(request.url);
    if (mapped.body.code !== 'UNAUTHORIZED' && mapped.body.code !== 'VALIDATION_FAILED') {
      console.error(`[${request.method} ${pathname}]`, err);
    }
    return new Response(JSON.stringify(mapped.body), {
      status: mapped.status,
      headers: { 'Content-Type': 'application/json', ...mapped.headers },
    });
  }
});

/**
 * Server functions answer in-band: Start serializes a thrown error into the
 * response body, so `errorMappingMiddleware` above never sees it and the call
 * would answer 200. This gives a refused call the same status (and
 * `Retry-After`) on the wire; the client still rethrows the error itself.
 */
export const errorStatusFnMiddleware = createMiddleware({ type: 'function' }).server(async ({ next }) => {
  try {
    return await next();
  } catch (err) {
    const mapped = payloadFor(err);
    if (mapped) {
      const { setResponseHeader, setResponseStatus } = await import('@tanstack/react-start/server');
      setResponseStatus(mapped.status);
      for (const [name, value] of Object.entries(mapped.headers ?? {})) setResponseHeader(name, value);
    }
    throw err;
  }
});
