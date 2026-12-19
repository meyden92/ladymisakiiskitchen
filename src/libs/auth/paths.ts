/**
 * Where better-auth's mail links land and where sign-in may send a visitor
 * back to. Shared by the server (registration)
 * and the browser (resend, forgotten password), so it imports nothing.
 */

/** The confirmation link signs in and lands here, or here with `?error=`. */
export const VERIFIED_CALLBACK_PATH = '/registrieren/bestaetigt';

/** The reset link lands here with `?token=`, or with `?error=` once used or expired. */
export const RESET_PASSWORD_PATH = '/passwort-zuruecksetzen';

/** A stand-in origin: only what resolves onto it is a path on this site. */
const OWN_ORIGIN = 'https://julskitchen.invalid';

/**
 * The `redirect` target after sign-in, or `/`. Resolved the way the browser
 * will resolve it (a backslash counts as a slash, tabs vanish), so nothing
 * that lands on another origin passes: no open redirect.
 */
export function safeRedirectPath(value: string | undefined): string {
  if (!value?.startsWith('/')) return '/';
  const url = new URL(value, OWN_ORIGIN);
  return url.origin === OWN_ORIGIN ? `${url.pathname}${url.search}${url.hash}` : '/';
}
