import { createMiddleware } from '@tanstack/react-start';
import { checkRateLimit, type RateLimitConfig } from '@/libs/api/rate-limit';
import { clientIp } from '@/libs/client-ip';
import { RateLimitError } from '@/libs/errors';

export type { RateLimitConfig };

export const rateLimitedMiddleware = (cfg: RateLimitConfig) =>
  createMiddleware({ type: 'function' }).server(async ({ next }) => {
    const { getRequest, getRequestIP } = await import('@tanstack/react-start/server');
    const { env } = await import('@/libs/env');
    // Same switch as better-auth's limiter: on in production (and the E2E stack) only.
    if (env.NODE_ENV !== 'production') return next();
    const ip = clientIp(getRequest().headers, env.TRUSTED_PROXY_HOPS, getRequestIP());
    if (!ip) throw new Error('Unable to determine client IP for rate limiting');
    const result = checkRateLimit(`${cfg.scope}:ip:${ip}`, cfg.windowMs, cfg.max);
    if (!result.allowed) throw new RateLimitError(result.retryAfterMs);
    return next();
  });
