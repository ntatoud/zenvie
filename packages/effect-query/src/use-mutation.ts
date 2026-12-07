import { useMutation as useQueryMutation } from "@tanstack/react-query";
import type {
  DefaultError,
  UseMutationOptions,
  UseMutationResult,
} from "@tanstack/react-query";
import type { Effect } from "effect";

import { mutateEffect } from "#/mutate-effect.ts";

export type EffectMutationResult<TData, TError, TVariables, TOnMutateResult> =
  Omit<
    UseMutationResult<TData, TError, TVariables, TOnMutateResult>,
    "mutate" | "mutateAsync"
  > & {
    /** Runs the mutation as an Effect that fails with its typed error. */
    readonly mutate: (variables: TVariables) => Effect.Effect<TData, TError>;
  };

/**
 * TanStack Query's `useMutation`, whose `mutate` returns an Effect:
 * `useMutation(api.auth.signUp.mutationOptions())`, then
 * `signUp.mutate(input).pipe(Effect.catchTags(...))`.
 */
export const useMutation = <
  TData = unknown,
  TError = DefaultError,
  TVariables = void,
  TOnMutateResult = unknown,
>(
  options: UseMutationOptions<TData, TError, TVariables, TOnMutateResult>
) => {
  const {
    mutate: _mutate,
    mutateAsync,
    ...mutation
  } = useQueryMutation(options);

  return { ...mutation, mutate: mutateEffect(mutateAsync) };
};
