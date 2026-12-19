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

/** A failure caused by what someone typed or chose, carrying a German message safe to show them verbatim. */
export class UserFacingError extends Error {
  readonly status: number;

  constructor(message: string, status = 400) {
    super(message);
    this.name = 'UserFacingError';
    this.status = status;
  }
}

export class RateLimitError extends Error {
  readonly retryAfterMs: number;

  constructor(retryAfterMs: number) {
    super('Zu viele Anfragen. Bitte versuche es gleich noch einmal.');
    this.name = 'RateLimitError';
    this.retryAfterMs = retryAfterMs;
  }
}
