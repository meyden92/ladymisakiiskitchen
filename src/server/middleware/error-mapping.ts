import { createMiddleware } from '@tanstack/react-start';
import { ZodError } from 'zod';
import { ForbiddenError, GENERIC_ERROR_MESSAGE, RateLimitError, UnauthorizedError, UserFacingError } from '@/libs/errors';

type ErrorPayload = {
  error: string;
  code: 'UNAUTHORIZED' | 'FORBIDDEN' | 'VALIDATION_FAILED' | 'RATE_LIMITED';
  details?: unknown;
};

/** The Postgres SQLSTATE of `err` or of an error it wraps: Drizzle wraps the driver's error as `cause`. */
function hasSqlState(err: unknown, state: '23505' | '23503'): boolean {
  for (let current = err; current instanceof Error; current = current.cause) {
    if ('code' in current && current.code === state) return true;
  }
  return false;
}

/**
 * The one place a constraint violation becomes a German answer. A unique index
 * trips when the same name or slug is saved twice at once (the check before the
 * write saw it free); a foreign key when a chosen photo, category or ingredient
 * was deleted meanwhile. Either way a reload and a second try resolves it.
 */
function userFacingDatabaseError(err: unknown): UserFacingError | null {
  if (hasSqlState(err, '23505')) {
    return new UserFacingError('Gerade wurde etwas mit demselben Namen gespeichert. Versuch es bitte noch einmal.', 409);
  }
  if (hasSqlState(err, '23503')) {
    return new UserFacingError(
      'Ein gewähltes Foto, eine Kategorie oder eine Zutat gibt es nicht mehr. Lade die Seite neu und versuch es noch einmal.',
      409,
    );
  }
  return null;
}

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
  } catch (caught) {
    const err = userFacingDatabaseError(caught) ?? caught;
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
 *
 * Only the message crosses to the browser, and every client shows it as it is,
 * so an error without a message written for the user (Start's validator
 * output, a driver or programming error, a ZodError's issue list) leaves as
 * the generic German one. `loggingFnMiddleware` runs inside this one and logs
 * the original.
 */
export const errorStatusFnMiddleware = createMiddleware({ type: 'function' }).server(async ({ next }) => {
  try {
    return await next();
  } catch (caught) {
    // redirect() and notFound() are thrown as plain objects and pass through.
    if (!(caught instanceof Error)) throw caught;
    const err = userFacingDatabaseError(caught) ?? caught;
    const mapped = payloadFor(err);
    const { setResponseHeader, setResponseStatus } = await import('@tanstack/react-start/server');
    if (!mapped) {
      setResponseStatus(500);
      throw new Error(GENERIC_ERROR_MESSAGE);
    }
    setResponseStatus(mapped.status);
    for (const [name, value] of Object.entries(mapped.headers ?? {})) setResponseHeader(name, value);
    throw err instanceof ZodError ? new UserFacingError(mapped.body.error) : err;
  }
});
