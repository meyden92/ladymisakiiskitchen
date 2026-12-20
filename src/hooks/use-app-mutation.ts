import { type QueryKey, useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { GENERIC_ERROR_MESSAGE } from '@/libs/errors';

type ServerFnCall<TIn, TOut> = (args: { data: TIn }) => Promise<TOut>;

interface UseAppMutationOptions<TIn, TOut> {
  invalidates?: QueryKey[];
  /** Shown via toast.success after the mutation succeeds. */
  successMessage?: string | ((data: TOut) => string);
  onSuccess?: (data: TOut, variables: TIn) => void;
  /**
   * Shows the change at once: `update` writes it into the cache under
   * `queryKey` before the call. A failure puts the earlier data back; either
   * way the query is refetched once the call settles.
   */
  optimistic?: { queryKey: QueryKey; update: (variables: TIn) => void };
}

/**
 * The standard mutation: call the server function, invalidate, toast. A
 * failure toasts the server's German message.
 */
export function useAppMutation<TIn, TOut>(fn: ServerFnCall<TIn, TOut>, opts: UseAppMutationOptions<TIn, TOut> = {}) {
  const queryClient = useQueryClient();
  const { optimistic } = opts;

  return useMutation({
    mutationFn: (data: TIn) => fn({ data }),
    onMutate: async (variables) => {
      if (!optimistic) return undefined;
      // A refetch still in flight would overwrite the change with the old data.
      await queryClient.cancelQueries({ queryKey: optimistic.queryKey });
      const before: unknown = queryClient.getQueryData(optimistic.queryKey);
      optimistic.update(variables);
      return { before };
    },
    onSuccess: (data, variables) => {
      for (const key of opts.invalidates ?? []) {
        queryClient.invalidateQueries({ queryKey: key });
      }
      if (opts.successMessage) {
        toast.success(typeof opts.successMessage === 'function' ? opts.successMessage(data) : opts.successMessage);
      }
      opts.onSuccess?.(data, variables);
    },
    onError: (error: Error, _variables, context) => {
      if (optimistic && context) queryClient.setQueryData(optimistic.queryKey, context.before);
      // Server functions only ever answer with a German message (errorStatusFnMiddleware); a failed
      // fetch rejects with the browser's own English text as a TypeError.
      const shown = error instanceof TypeError ? '' : error.message;
      toast.error(shown || GENERIC_ERROR_MESSAGE);
    },
    onSettled: () => {
      if (optimistic) queryClient.invalidateQueries({ queryKey: optimistic.queryKey });
    },
  });
}
