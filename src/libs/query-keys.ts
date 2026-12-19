/**
 * Centralized cache keys for TanStack Query. Every query and every
 * `useAppMutation({ invalidates })` takes its key from here. Empty until the
 * first query arrives.
 */
export const queryKeys = {} as const;
