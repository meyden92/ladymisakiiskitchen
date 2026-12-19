/**
 * German text for what better-auth's browser client reports. Only the cases a
 * page has no own wording for land here.
 */

/** The shape of `error` in a better-auth client result. */
export interface AuthClientError {
  status: number;
  code?: string | undefined;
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

export function rateLimitMessage(retryAfterSeconds: number | null): string {
  if (retryAfterSeconds === null) return 'Zu viele Versuche. Bitte warte einen Moment und versuch es dann noch einmal.';
  const minutes = Math.max(1, Math.ceil(retryAfterSeconds / 60));
  return `Zu viele Versuche. Bitte warte ${minutes === 1 ? 'eine Minute' : `${minutes} Minuten`} und versuch es dann noch einmal.`;
}

export function authErrorMessage(error: AuthClientError, retryAfterSeconds: number | null = null): string {
  if (error.status === 429) return rateLimitMessage(retryAfterSeconds);
  return 'Das hat gerade nicht geklappt. Versuch es gleich noch einmal.';
}
