/**
 * Centralized cache keys for TanStack Query. Every query and every
 * `useAppMutation({ invalidates })` takes its key from here.
 */
export const queryKeys = {
  session: ['session'],
  ingredients: {
    all: ['ingredients'],
    list: (search: { q: string; page: number }) => ['ingredients', 'list', search],
    detail: (id: string) => ['ingredients', 'detail', id],
    suggest: (q: string) => ['ingredients', 'suggest', q],
  },
  categories: ['categories'],
  tags: ['tags'],
} as const;
