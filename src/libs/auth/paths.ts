/**
 * Where better-auth's mail links land. Shared by the server (registration)
 * and the browser (resend, forgotten password), so it imports nothing.
 */

/** The confirmation link signs in and lands here, or here with `?error=`. */
export const VERIFIED_CALLBACK_PATH = '/registrieren/bestaetigt';

/** The reset link lands here with `?token=`, or with `?error=` once used or expired. */
export const RESET_PASSWORD_PATH = '/passwort-zuruecksetzen';
