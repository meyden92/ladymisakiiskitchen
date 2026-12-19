import type { QueryClient } from '@tanstack/react-query';

export interface RootRouteContext {
  queryClient: QueryClient;
  /** Stays `null` until the account ticket (#4) fills it with better-auth's session. */
  session: null;
}
