import { createMiddleware } from '@tanstack/react-start';
import { checkRateLimit, type RateLimitConfig } from '@/libs/api/rate-limit';
import { clientIp } from '@/libs/client-ip';
import { RateLimitError } from '@/libs/errors';

export type { RateLimitConfig };

/**
 * Counts the current request against `cfg` for its client address and throws
 * RateLimitError once the window is used up. Same switch as better-auth's
 * limiter: on in production (and the E2E stack) only.
 */
export async function enforceRateLimit(cfg: RateLimitConfig): Promise<void> {
  const { getRequest, getRequestIP } = await import('@tanstack/react-start/server');
  const { env } = await import('@/libs/env');
  if (env.NODE_ENV !== 'production') return;
  const ip = clientIp(getRequest().headers, env.TRUSTED_PROXY_HOPS, getRequestIP());
  if (!ip) throw new Error('Unable to determine client IP for rate limiting');
  const result = checkRateLimit(`${cfg.scope}:ip:${ip}`, cfg.windowMs, cfg.max);
  if (!result.allowed) throw new RateLimitError(result.retryAfterMs);
}

export const rateLimitedMiddleware = (cfg: RateLimitConfig) =>
  createMiddleware({ type: 'function' }).server(async ({ next }) => {
    await enforceRateLimit(cfg);
    return next();
  });
