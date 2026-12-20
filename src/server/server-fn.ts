import type { AnyFunctionMiddleware } from '@tanstack/react-start';
import type { Role } from '@/libs/auth/roles';
import { authorMiddleware, memberMiddleware } from './middleware/auth';
import { type RateLimitConfig, rateLimitedMiddleware } from './middleware/rate-limit';

export type AuthLevel = 'none' | Role;

export interface AppMiddlewareOptions {
  /** Defaults to 'member': a server function is public only when it says `auth: 'none'`. */
  auth?: AuthLevel;
  rateLimit?: RateLimitConfig;
}

function authMiddleware(auth: AuthLevel): AnyFunctionMiddleware[] {
  switch (auth) {
    case 'none':
      return [];
    case 'member':
      return [memberMiddleware];
    case 'author':
      return [authorMiddleware];
    default: {
      const unhandled: never = auth;
      throw new Error(`Unhandled auth level: ${unhandled}`);
    }
  }
}

// Returns the middleware array for a server function. Use as:
//   createServerFn({ method: 'POST' }).middleware(appMiddleware({ auth: 'member' }))
// Inlined at the call site so the TanStack Start vite plugin can statically
// detect `createServerFn(...).handler(...)` and split it into client/server bundles.
export function appMiddleware(opts: AppMiddlewareOptions = {}): AnyFunctionMiddleware[] {
  const { auth = 'member', rateLimit } = opts;

  const fnMiddleware: AnyFunctionMiddleware[] = [];
  if (rateLimit) fnMiddleware.push(rateLimitedMiddleware(rateLimit));
  fnMiddleware.push(...authMiddleware(auth));
  return fnMiddleware;
}
