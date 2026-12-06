import { Effect } from "effect";

import { useMutation } from "@zenvie/effect-query/use-mutation";

import { api } from "#/lib/api.ts";
import { refetchingOnSettled } from "#/lib/refetching.ts";

/** A Friend, by Handle, in a Circle, by id. */
interface Membership {
  readonly handle: string;
  readonly id: string;
}

/**
 * With `friendMayBeGone`, a Friend no longer a Friend counts as taken out, as
 * they are out of every Circle already. A Circle's Friends sets it; a Friend's
 * Circles does not, since that Friend gone means the whole choice is.
 */
export const useSaveMemberships = (
  membership: (value: string) => Membership,
  { friendMayBeGone = false }: { readonly friendMayBeGone?: boolean } = {}
) => {
  // Saved or not, some may have changed: the counts and members are read again.
  const add = useMutation(
    api.circles.addFriend.mutationOptions(
      refetchingOnSettled(api.circles.key())
    )
  );

  const remove = useMutation(
    api.circles.removeFriend.mutationOptions(
      refetchingOnSettled(api.circles.key())
    )
  );

  const takeOut = (params: Membership) =>
    remove
      .mutate({ params })
      .pipe(
        Effect.catchTag("FriendNotFound", (gone) =>
          friendMayBeGone ? Effect.void : Effect.fail(gone)
        )
      );

  /**
   * Adds the values ticked since `before` and takes out those unticked, all at
   * once, so only the ones of `wanted` hold. Rejects with the first failure.
   */
  return (before: readonly string[], wanted: readonly string[]) => {
    const was = new Set(before);
    const want = new Set(wanted);

    return Effect.all(
      [
        ...wanted.flatMap((value) =>
          was.has(value) ? [] : [add.mutate({ params: membership(value) })]
        ),
        ...before.flatMap((value) =>
          want.has(value) ? [] : [takeOut(membership(value))]
        ),
      ],
      { concurrency: "unbounded", discard: true }
    );
  };
};
