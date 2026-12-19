import type { QueryClient } from '@tanstack/react-query';
import type { getCurrentSession } from '@/server/fns/session';

export interface RootRouteContext {
  queryClient: QueryClient;
  /** The signed-in account, or null for a visitor; the root route fills it on every navigation. */
  session: Awaited<ReturnType<typeof getCurrentSession>>;
}
