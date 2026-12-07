import type { MutateFunction } from "@tanstack/react-query";
import { Effect } from "effect";

/**
 * A mutation's `mutateAsync` as a function that returns an Effect: it runs the
 * mutation, callbacks and pending state included, and fails with the
 * mutation's typed error.
 */
export const mutateEffect =
  <TData, TError, TVariables, TOnMutateResult>(
    mutateAsync: MutateFunction<TData, TError, TVariables, TOnMutateResult>
  ) =>
  (variables: TVariables) =>
    Effect.tryPromise({
      // SAFETY: TanStack Query rejects `mutateAsync` with the mutation's `TError`, the endpoint's errors.
      // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- see SAFETY
      catch: (error) => error as TError,
      try: async () => await mutateAsync(variables),
    });
