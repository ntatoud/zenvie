import type {
  MutationFunctionContext,
  MutationOptions,
  QueryKey,
} from "@tanstack/react-query";

import { toast } from "@zenvie/ui/toast";

/**
 * Reads the queries under each key again, from the context a mutation's
 * callbacks receive. For a callback that does more; one that only
 * invalidates spreads `invalidateOnSuccess` or `invalidateOnSettled` instead.
 */
export const invalidate = async (
  { client }: Pick<MutationFunctionContext, "client">,
  ...keys: readonly QueryKey[]
): Promise<void> => {
  await Promise.all(
    keys.map(async (queryKey) => {
      await client.invalidateQueries({ queryKey });
    })
  );
};

// Each answers the options of any mutation: they read only the context.
type AnyMutationOptions = MutationOptions<unknown, unknown, unknown>;

/**
 * The options of a mutation that reads the queries under each key again once
 * it succeeds, to spread into `mutationOptions`.
 */
export const invalidateOnSuccess = (
  ...keys: readonly QueryKey[]
): Pick<AnyMutationOptions, "onSuccess"> => ({
  onSuccess: async (_data, _variables, _onMutateResult, context) => {
    await invalidate(context, ...keys);
  },
});

/**
 * The options of a mutation that reads the queries under each key again once
 * it settles, done or failed: a failure may have changed some of them too.
 */
export const invalidateOnSettled = (
  ...keys: readonly QueryKey[]
): Pick<AnyMutationOptions, "onSettled"> => ({
  onSettled: async (_data, _error, _variables, _onMutateResult, context) => {
    await invalidate(context, ...keys);
  },
});

/**
 * The options of a mutation that says in a toast it failed, with `message`,
 * called when it fails.
 */
export const toastingFailure = (
  message: () => string
): Pick<AnyMutationOptions, "onError"> => ({
  onError: () => {
    toast.error(message());
  },
});
