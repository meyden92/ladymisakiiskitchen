import { createServerFn } from '@tanstack/react-start';
import { appMiddleware } from '@/server/server-fn';

/** The signed-in account for the root route's context, or null for a visitor. */
export const getCurrentSession = createServerFn({ method: 'GET' })
  .middleware(appMiddleware({ auth: 'none' }))
  .handler(async () => {
    const [{ getRequestHeaders }, { getOptionalUser }] = await Promise.all([
      import('@tanstack/react-start/server'),
      import('@/libs/auth/guards'),
    ]);
    const user = await getOptionalUser(getRequestHeaders());
    return user ? { user } : null;
  });
