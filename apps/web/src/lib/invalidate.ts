import type {
  MutationFunctionContext,
  MutationOptions,
  QueryClient,
  QueryKey,
} from "@tanstack/react-query";

import { toast } from "@zenvie/ui/toast";

export const invalidate = async (
  { client }: Pick<MutationFunctionContext, "client">,
  ...keys: readonly QueryKey[]
) => {
  await Promise.all(
    keys.map(async (queryKey) => {
      await client.invalidateQueries({ queryKey });
    })
  );
};

/** Reads `queryKey` again outside a mutation, joining a read already under way instead of cancelling it. */
export const invalidateJoining = async (
  client: QueryClient,
  queryKey: QueryKey
) => {
  await client.invalidateQueries({ queryKey }, { cancelRefetch: false });
};

type AnyMutationOptions = MutationOptions<unknown, unknown, unknown>;

export const invalidateOnSuccess = (...keys: readonly QueryKey[]) =>
  ({
    onSuccess: async (_data, _variables, _onMutateResult, context) => {
      await invalidate(context, ...keys);
    },
  }) satisfies Pick<AnyMutationOptions, "onSuccess">;

/** Mutation options that invalidate the keys once settled: a failure may have changed them too. */
export const invalidateOnSettled = (...keys: readonly QueryKey[]) =>
  ({
    onSettled: async (_data, _error, _variables, _onMutateResult, context) => {
      await invalidate(context, ...keys);
    },
  }) satisfies Pick<AnyMutationOptions, "onSettled">;

export const toastingFailure = (message: () => string) =>
  ({
    onError: () => {
      toast.error(message());
    },
  }) satisfies Pick<AnyMutationOptions, "onError">;
