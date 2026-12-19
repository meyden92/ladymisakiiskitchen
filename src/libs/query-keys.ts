/**
 * Centralized cache keys for TanStack Query. Every query and every
 * `useAppMutation({ invalidates })` takes its key from here.
 */
export const queryKeys = {
  session: ['session'],
} as const;
