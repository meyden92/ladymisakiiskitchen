/**
 * Errors `error-mapping` turns into HTTP responses. Kept free of imports: the
 * mapping matches on these classes and reaches the client bundle through
 * `appMiddleware`.
 */
export class UnauthorizedError extends Error {
  status = 401;

  constructor(message = 'Bitte melde dich an.') {
    super(message);
    this.name = 'UnauthorizedError';
  }
}

export class ForbiddenError extends Error {
  status = 403;

  constructor(message = 'Dafür hast du keine Berechtigung.') {
    super(message);
    this.name = 'ForbiddenError';
  }
}

/** What the browser shows for a failure that has no message written for the user. */
export const GENERIC_ERROR_MESSAGE = 'Das hat gerade nicht geklappt. Versuch es gleich noch einmal.';

/** A failure caused by what someone typed or chose, carrying a German message safe to show them verbatim. */
export class UserFacingError extends Error {
  readonly status: number;

  constructor(message: string, status = 400) {
    super(message);
    this.name = 'UserFacingError';
    this.status = status;
  }
}

/** The German "wait and retry" text for every rate limit, naming the waiting time when it is known. */
export function rateLimitMessage(retryAfterSeconds: number | null): string {
  if (retryAfterSeconds === null) return 'Zu viele Versuche. Bitte warte einen Moment und versuch es dann noch einmal.';
  const minutes = Math.max(1, Math.ceil(retryAfterSeconds / 60));
  return `Zu viele Versuche. Bitte warte ${minutes === 1 ? 'eine Minute' : `${minutes} Minuten`} und versuch es dann noch einmal.`;
}

export class RateLimitError extends Error {
  readonly retryAfterMs: number;

  constructor(retryAfterMs: number) {
    super(rateLimitMessage(retryAfterMs / 1000));
    this.name = 'RateLimitError';
    this.retryAfterMs = retryAfterMs;
  }
}
