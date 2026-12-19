import type { AnyFunctionMiddleware } from '@tanstack/react-start';
import { paginatedMiddleware } from './middleware/pagination';
import { type RateLimitConfig, rateLimitedMiddleware } from './middleware/rate-limit';

export type AuthLevel = 'none' | 'member' | 'author';

export interface AppMiddlewareOptions {
  auth?: AuthLevel;
  rateLimit?: RateLimitConfig;
  pagination?: boolean;
}

function authMiddleware(auth: AuthLevel): AnyFunctionMiddleware[] {
  switch (auth) {
    case 'none':
      return [];
    case 'member':
    case 'author':
      // The account ticket (#4) implements both levels.
      throw new Error(`auth level '${auth}' is not implemented yet`);
    default: {
      const unhandled: never = auth;
      throw new Error(`Unhandled auth level: ${unhandled}`);
    }
  }
}

// Returns the middleware array for a server function. Use as:
//   createServerFn({ method: 'POST' }).middleware(appMiddleware({ auth: 'none' }))
// Inlined at the call site so the TanStack Start vite plugin can statically
// detect `createServerFn(...).handler(...)` and split it into client/server bundles.
export function appMiddleware(opts: AppMiddlewareOptions = {}): AnyFunctionMiddleware[] {
  const { auth = 'none', pagination, rateLimit } = opts;

  const fnMiddleware: AnyFunctionMiddleware[] = [];
  if (rateLimit) fnMiddleware.push(rateLimitedMiddleware(rateLimit));
  fnMiddleware.push(...authMiddleware(auth));
  if (pagination) fnMiddleware.push(paginatedMiddleware);
  return fnMiddleware;
}
