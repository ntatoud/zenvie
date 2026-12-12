import { RiBookmarkLine } from "@remixicon/react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { Schema } from "effect";

import { FriendNotFound } from "@zenvie/contracts/friends/friend";
import { m } from "@zenvie/i18n/messages";
import { matchQuery } from "@zenvie/ui-state";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@zenvie/ui/alert-dialog";
import type { AlertDialogController } from "@zenvie/ui/alert-dialog";
import { toast } from "@zenvie/ui/toast";

import { api } from "#/lib/api.ts";
import { invalidate } from "#/lib/invalidate.ts";
import { optimistically, unlessGone } from "#/lib/optimistic-change.ts";
import { forgetFriend } from "#/modules/friends/friend-wishlists-collection.ts";
import { useFriendsCollection } from "#/modules/friends/friends-collection.ts";
import type { NamedFriend } from "#/modules/friends/named-friend.ts";
import { WriteButton } from "#/modules/offline/write-button.tsx";

const isFriendNotFound = Schema.is(FriendNotFound);

const counted =
  (
    one: (words: { name: string }) => string,
    many: (words: { count: number; name: string }) => string
  ) =>
  (count: number, name: string) => {
    if (count === 0) {
      return [];
    }

    return count === 1 ? [one({ name })] : [many({ count, name })];
  };

const mineOf = counted(
  m.friends_remove_warning_mine_one,
  m.friends_remove_warning_mine_many
);

const contributionsOf = counted(
  m.friends_remove_warning_contributions_one,
  m.friends_remove_warning_contributions_many
);

const useRemoveFriend = (
  { displayName: name, handle, id: friendId }: NamedFriend,
  onRemoved: (() => Promise<void>) | undefined
) => {
  const friends = useFriendsCollection();

  const { mutateAsync } = useMutation(
    api.friends.remove.mutationOptions({
      onSettled: async (_data, error, _variables, _onMutateResult, context) => {
        if (error === null || isFriendNotFound(error)) {
          await onRemoved?.();
          await forgetFriend(context.client, { handle, id: friendId });
        }

        await invalidate(context, api.friends.list.key(), api.circles.key());
      },
    })
  );

  const removeOnServer = async () => {
    try {
      await mutateAsync({ params: { handle } });
    } catch (error) {
      if (!isFriendNotFound(error)) {
        throw error;
      }
    }
  };

  const failed = () => m.friends_remove_failed({ name });

  const removeFrom = async (id: string) =>
    await optimistically({
      change: () => {
        friends.delete(id);
      },
      failed,
      save: async () => {
        await removeOnServer();
        await unlessGone(friends.utils.writeDelete(id));
      },
    });

  const removeUnlisted = async () => {
    try {
      await removeOnServer();

      return true;
    } catch {
      toast.error(failed());

      return false;
    }
  };

  return async () => {
    const id = friends.toArray.find((friend) => friend.handle === handle)?.id;

    const removed = await (id === undefined
      ? removeUnlisted()
      : removeFrom(id));

    if (!removed) {
      return;
    }

    toast.success(m.friends_removed({ name }));
  };
};

const CancelledReservations = ({
  lines,
  pending,
}: {
  readonly lines: readonly string[];
  readonly pending: boolean;
}) => (
  <ul
    aria-busy={pending}
    className="bg-muted/60 text-muted-foreground flex flex-col gap-2 rounded-2xl p-3 text-sm"
  >
    {lines.map((line) => (
      <li className="flex gap-2" key={line}>
        <RiBookmarkLine aria-hidden className="mt-0.5 size-4 shrink-0" />
        <span>{line}</span>
      </li>
    ))}
  </ul>
);

const RemoveFriendBody = ({
  controller,
  friend,
  onRemoved,
}: {
  readonly controller: AlertDialogController;
  readonly friend: NamedFriend;
  readonly onRemoved?: (() => Promise<void>) | undefined;
}) => {
  const { displayName: name, handle } = friend;

  const removal = useQuery(
    api.friends.removal.queryOptions({
      gcTime: 0,
      input: { params: { handle } },
    })
  );

  const remove = useRemoveFriend(friend, onRemoved);

  const confirm = async () => {
    controller.close();
    await remove();
  };

  const cancelled = matchQuery(removal, {
    Error: () => [m.friends_remove_warning()],
    Pending: () => [m.friends_remove_loading()],
    Success: ({ data }) => [
      ...mineOf(data.reservations, name),
      ...contributionsOf(data.contributions, name),
      m.friends_remove_warning_theirs({ name }),
    ],
  });

  return (
    <>
      <AlertDialogHeader className="place-items-start text-left">
        <AlertDialogTitle>{m.friends_remove_title({ name })}</AlertDialogTitle>
        <AlertDialogDescription className="text-wrap md:text-wrap">
          {m.friends_remove_warning_friendship()}
        </AlertDialogDescription>
      </AlertDialogHeader>
      <CancelledReservations lines={cancelled} pending={removal.isPending} />
      <AlertDialogFooter>
        <AlertDialogCancel>{m.common_cancel()}</AlertDialogCancel>
        <WriteButton
          disabled={removal.isPending}
          onClick={confirm}
          variant="destructive"
          wrapperClassName="grid"
        >
          {m.friends_remove_confirm()}
        </WriteButton>
      </AlertDialogFooter>
    </>
  );
};

export const RemoveFriendDialog = ({
  controller,
  friend,
  onRemoved,
}: {
  readonly controller: AlertDialogController;
  readonly friend: NamedFriend;
  readonly onRemoved?: (() => Promise<void>) | undefined;
}) => (
  <AlertDialog controller={controller}>
    <AlertDialogContent>
      <RemoveFriendBody
        controller={controller}
        friend={friend}
        onRemoved={onRemoved}
      />
    </AlertDialogContent>
  </AlertDialog>
);
