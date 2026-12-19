import { betterAuth } from 'better-auth';
import { tanstackStartCookies } from 'better-auth/tanstack-start';
import { authDatabaseAdapter } from '@/db/queries/auth';
import { PASSWORD_MIN_LENGTH } from '@/schemas/account-schema';
import { clientIp } from '../client-ip';
import { env } from '../env';
import { sendMail } from '../mail';
import { resetPassword, verifyEmail } from '../mail/templates';

// Server-only module. Do NOT import from client components.

const CLIENT_IP_HEADER = 'x-julskitchen-client-ip';

/**
 * better-auth on Drizzle, after luna's setup. Registration is open but goes
 * through the `registerMember` server function (honeypot first), so the public
 * sign-up endpoint is disabled; `auth.api.signUpEmail` is unaffected.
 */
export const auth = betterAuth({
  baseURL: env.BETTER_AUTH_URL,
  secret: env.BETTER_AUTH_SECRET,
  database: authDatabaseAdapter(),
  disabledPaths: ['/sign-up/email'],
  plugins: [tanstackStartCookies()],
  emailAndPassword: {
    enabled: true,
    requireEmailVerification: true,
    minPasswordLength: PASSWORD_MIN_LENGTH,
    sendResetPassword: async ({ user, url }) => sendMail({ to: user.email, ...resetPassword({ url }) }),
  },
  emailVerification: {
    sendVerificationEmail: async ({ user, url }) => sendMail({ to: user.email, ...verifyEmail({ url }) }),
    sendOnSignUp: true,
    autoSignInAfterVerification: true,
    expiresIn: 60 * 60 * 24,
  },
  user: {
    additionalFields: {
      // Never set through better-auth's endpoints; `auth:create-author` writes it.
      role: { type: 'string', input: false, defaultValue: 'member' },
    },
  },
  session: {
    expiresIn: 60 * 60 * 24 * 14,
    updateAge: 60 * 60 * 24,
    cookieCache: { enabled: true, maxAge: 60 * 5 },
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
  // Covers the requests through `/api/auth/*`. Registration bypasses it (it
  // runs through `auth.api`), so `registerMember` carries its own limit.
  // In-memory: the windows reset on deploy.
  rateLimit: {
    enabled: env.NODE_ENV === 'production',
    customRules: {
      '/sign-in/email': { window: 900, max: 5 },
      '/request-password-reset': { window: 3600, max: 3 },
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
