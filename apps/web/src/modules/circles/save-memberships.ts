import { useQueryClient } from "@tanstack/react-query";
import type { QueryClient } from "@tanstack/react-query";
import { Cause, Effect, Exit } from "effect";

import type { Friend } from "@zenvie/contracts/friends/friend";
import { useMutation } from "@zenvie/effect-query/use-mutation";
import { toast } from "@zenvie/ui/toast";

import { api } from "#/lib/api.ts";
import { optimistically } from "#/lib/optimistic-change.ts";
import { useCirclesCollection } from "#/modules/circles/circles-collection.ts";
import {
  readFriend,
  useFriendsCollection,
} from "#/modules/friends/friends-collection.ts";

interface Membership {
  readonly handle: string;
  readonly id: string;
}

const membersKey = (id: string) =>
  api.circles.friends.queryOptions({ input: { params: { id } } }).queryKey;

const showMembers = (
  client: QueryClient,
  id: string,
  change: (members: readonly Friend[]) => readonly Friend[]
) => {
  client.setQueryData(membersKey(id), (members) =>
    members === undefined ? members : change(members)
  );
};

const changesOf = (
  membership: (value: string) => Membership,
  before: readonly string[],
  wanted: readonly string[]
) => {
  const was = new Set(before);
  const want = new Set(wanted);

  return {
    added: wanted.flatMap((value) =>
      was.has(value) ? [] : [membership(value)]
    ),
    removed: before.flatMap((value) =>
      want.has(value) ? [] : [membership(value)]
    ),
  };
};

interface Words {
  readonly failed: (refusalTag: string | undefined) => string;
  readonly saved: string;
}

/**
 * Counts and members change at once; a refusal rolls them back. With
 * `friendMayBeGone` (a Circle's Friends), a Friend no longer a Friend counts as
 * taken out; a Friend's Circles leaves it, that Friend gone voiding the choice.
 */
export const useSaveMemberships = (
  membership: (value: string) => Membership,
  { friendMayBeGone = false }: { readonly friendMayBeGone?: boolean } = {}
) => {
  const client = useQueryClient();
  const circles = useCirclesCollection();
  const friends = useFriendsCollection();
  const add = useMutation(api.circles.addFriend.mutationOptions());
  const remove = useMutation(api.circles.removeFriend.mutationOptions());

  const takeOut = (params: Membership) =>
    remove
      .mutate({ params })
      .pipe(
        Effect.catchTag("FriendNotFound", (gone) =>
          friendMayBeGone ? Effect.void : Effect.fail(gone)
        )
      );

  const recount = (id: string, by: number) => {
    if (circles.has(id)) {
      circles.update(id, (draft) => {
        draft.friendCount += by;
      });
    }
  };

  const readAgain = async () => {
    await Promise.all([
      circles.utils.refetch(),
      client.invalidateQueries({ queryKey: api.circles.friends.key() }),
    ]);
  };

  return async (
    before: readonly string[],
    wanted: readonly string[],
    words: Words
  ) => {
    const { added, removed } = changesOf(membership, before, wanted);

    if (added.length + removed.length === 0) {
      toast.success(words.saved);

      return;
    }

    const saved = await optimistically({
      change: () => {
        const byHandle = new Map(
          friends.toArray.map((row) => [row.handle, readFriend(row)])
        );

        for (const { handle, id } of added) {
          recount(id, 1);
          const friend = byHandle.get(handle);

          if (friend !== undefined) {
            showMembers(client, id, (members) => [...members, friend]);
          }
        }

        for (const { handle, id } of removed) {
          recount(id, -1);
          showMembers(client, id, (members) =>
            members.filter((member) => member.handle !== handle)
          );
        }
      },
      failed: words.failed,
      save: async () => {
        const outcome = await Effect.runPromise(
          Effect.exit(
            Effect.all(
              [
                ...added.map((params) => add.mutate({ params })),
                ...removed.map(takeOut),
              ],
              { concurrency: "unbounded", discard: true }
            )
          )
        );

        await readAgain();

        if (Exit.isFailure(outcome)) {
          throw Cause.squash(outcome.cause);
        }
      },
    });

    if (saved) {
      toast.success(words.saved);
    }
  };
};
