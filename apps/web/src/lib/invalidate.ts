import type {
  MutationFunctionContext,
  MutationOptions,
  QueryKey,
} from "@tanstack/react-query";

import { toast } from "@zenvie/ui/toast";

/** Invalidates the queries under each key, from a mutation callback's context. */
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

type AnyMutationOptions = MutationOptions<unknown, unknown, unknown>;

/** Mutation options that invalidate the keys on success. */
export const invalidateOnSuccess = (
  ...keys: readonly QueryKey[]
): Pick<AnyMutationOptions, "onSuccess"> => ({
  onSuccess: async (_data, _variables, _onMutateResult, context) => {
    await invalidate(context, ...keys);
  },
});

/** Mutation options that invalidate the keys once settled: a failure may have changed them too. */
export const invalidateOnSettled = (
  ...keys: readonly QueryKey[]
): Pick<AnyMutationOptions, "onSettled"> => ({
  onSettled: async (_data, _error, _variables, _onMutateResult, context) => {
    await invalidate(context, ...keys);
  },
});

/** Mutation options that toast `message` on failure. */
export const toastingFailure = (
  message: () => string
): Pick<AnyMutationOptions, "onError"> => ({
  onError: () => {
    toast.error(message());
  },
});
