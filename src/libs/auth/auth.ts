import { AsyncLocalStorage } from 'node:async_hooks';
import { betterAuth } from 'better-auth';
import { APIError } from 'better-auth/api';
import { tanstackStartCookies } from 'better-auth/tanstack-start';
import { authDatabaseAdapter, hasPassword, markEmailVerified } from '@/db/queries/auth';
import { PASSWORD_MIN_LENGTH } from '@/schemas/account-schema';
import { clientIp } from '../client-ip';
import { env } from '../env';
import { UserFacingError } from '../errors';
import { type Mail, sendMail } from '../mail';
import { inviteMember, resetPassword, verifyEmail } from '../mail/templates';
import { MAIL_NOT_SENT_CODE } from './auth-errors';

// Server-only module. Do NOT import from client components.

const CLIENT_IP_HEADER = 'x-julskitchen-client-ip';

/** Holds the mail failure of the `unsentMailDuring` call it runs in. */
const mailFailures = new AsyncLocalStorage<{ failure: UserFacingError | null }>();

/**
 * Sends an account mail from inside better-auth. A failure is recorded for
 * `unsentMailDuring` and rethrown as an APIError, which better-auth's own
 * routes (resend) hand to the browser with the Mailer's German message.
 */
async function sendAuthMail(mail: Mail): Promise<void> {
  try {
    await sendMail(mail);
  } catch (error) {
    if (!(error instanceof UserFacingError)) throw error;
    const store = mailFailures.getStore();
    if (store) store.failure = error;
    throw new APIError('SERVICE_UNAVAILABLE', { message: error.message, code: MAIL_NOT_SENT_CODE });
  }
}

/**
 * Runs an `auth.api` call and returns the mail failure better-auth swallowed
 * during it, or null. Sign-up and password reset send through
 * `runInBackgroundOrAwait`, which only logs a failed send.
 */
export async function unsentMailDuring(run: () => Promise<unknown>): Promise<UserFacingError | null> {
  const store: { failure: UserFacingError | null } = { failure: null };
  await mailFailures.run(store, run);
  return store.failure;
}

/**
 * better-auth on Drizzle, after luna's setup. Registration is open but goes
 * through the `registerMember` server function (honeypot first), and a reset
 * mail is requested through `requestPasswordReset`, which reports a failed
 * send; both public endpoints are disabled, `auth.api` is unaffected.
 */
export const auth = betterAuth({
  baseURL: env.BETTER_AUTH_URL,
  secret: env.BETTER_AUTH_SECRET,
  database: authDatabaseAdapter(),
  disabledPaths: ['/sign-up/email', '/request-password-reset'],
  plugins: [tanstackStartCookies()],
  emailAndPassword: {
    enabled: true,
    requireEmailVerification: true,
    minPasswordLength: PASSWORD_MIN_LENGTH,
    revokeSessionsOnPasswordReset: true,
    // An account without a password is an invitation (`inviteMember`); its link sets the first password.
    sendResetPassword: async ({ user, url }) =>
      sendAuthMail({ to: user.email, ...((await hasPassword(user.id)) ? resetPassword({ url }) : inviteMember({ url })) }),
    onPasswordReset: ({ user }) => markEmailVerified(user.id),
  },
  emailVerification: {
    sendVerificationEmail: async ({ user, url }) => sendAuthMail({ to: user.email, ...verifyEmail({ url }) }),
    sendOnSignUp: true,
    autoSignInAfterVerification: true,
    expiresIn: 60 * 60 * 24,
  },
  user: {
    additionalFields: {
      // Never set through better-auth's endpoints; `auth:create-author` and the member list write it.
      role: { type: 'string', input: false, defaultValue: 'member' },
      // Written only by the Profilbild upload and `setOwnStatus`; listed so the session carries them.
      avatarImageId: { type: 'string', input: false, required: false },
      status: { type: 'string', input: false, required: false },
      // Written only by `registerMember` and `setOwnUsername`, once: `input: false` keeps `/update-user` from changing it.
      username: { type: 'string', input: false, required: false },
    },
  },
  session: {
    expiresIn: 60 * 60 * 24 * 14,
    updateAge: 60 * 60 * 24,
    // Off: the cache sets a second cookie (session_data), and the site sets only the session cookie.
    cookieCache: { enabled: false },
  },
  advanced: {
    cookiePrefix: 'julskitchen',
    defaultCookieAttributes: {
      sameSite: 'lax',
      secure: env.NODE_ENV === 'production',
      httpOnly: true,
    },
    ipAddress: {
      // Set only by `handleAuthRequest`, never taken from the client.
      ipAddressHeaders: [CLIENT_IP_HEADER],
    },
  },
  // Covers the requests through `/api/auth/*`. Registration and the reset
  // request run through `auth.api` and bypass it, so their server functions
  // carry their own limits.
  // In-memory: the windows reset on deploy.
  rateLimit: {
    enabled: env.NODE_ENV === 'production',
    customRules: {
      '/sign-in/email': { window: 900, max: 5 },
      '/send-verification-email': { window: 3600, max: 3 },
    },
  },
});

/**
 * Hands a request from the `/api/auth/*` route to better-auth, replacing
 * CLIENT_IP_HEADER with the address `clientIp` derives from the socket peer
 * and TRUSTED_PROXY_HOPS: whatever IP header a client sends never reaches the
 * rate limiter or the session record.
 */
export async function handleAuthRequest(request: Request, socketIp: string | undefined): Promise<Response> {
  const headers = new Headers(request.headers);
  headers.delete(CLIENT_IP_HEADER);
  const ip = clientIp(request.headers, env.TRUSTED_PROXY_HOPS, socketIp);
  if (ip) headers.set(CLIENT_IP_HEADER, ip);
  // Rebuilt from its parts: under `vite dev` (Node) the incoming request is not
  // Node's own Request class, and `new Request(request, init)` rejects it.
  const body = request.method === 'GET' || request.method === 'HEAD' ? undefined : await request.arrayBuffer();
  return auth.handler(new Request(request.url, { method: request.method, headers, body, signal: request.signal }));
}
