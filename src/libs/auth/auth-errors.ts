/**
 * German text for what better-auth's browser client reports. Only the cases a
 * page has no own wording for land here.
 */

import { rateLimitMessage } from '../errors';

/** better-auth error code for a mail the Mailer could not send; its message is the Mailer's German text. */
export const MAIL_NOT_SENT_CODE = 'MAIL_NOT_SENT';

/** The shape of `error` in a better-auth client result. */
export interface AuthClientError {
  status: number;
  code?: string | undefined;
  message?: string | undefined;
}

/**
 * Collects better-auth's `X-Retry-After` (seconds) from a failed call. Pass
 * `fetchOptions` to the client method, then read `seconds()`.
 */
export function retryAfterTracker() {
  let seconds: number | null = null;
  return {
    fetchOptions: {
      onError: ({ response }: { response: Response }) => {
        const header = response.headers.get('X-Retry-After');
        seconds = header === null ? null : Number(header);
      },
    },
    seconds: () => seconds,
  };
}

export function authErrorMessage(error: AuthClientError, retryAfterSeconds: number | null = null): string {
  if (error.status === 429) return rateLimitMessage(retryAfterSeconds);
  // The Mailer's own German text, carried by the APIError `sendAuthMail` throws.
  if (error.code === MAIL_NOT_SENT_CODE && error.message) return error.message;
  return 'Das hat gerade nicht geklappt. Versuch es gleich noch einmal.';
}
