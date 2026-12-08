import { RiBookmarkLine } from "@remixicon/react";
import { useMutation, useQuery } from "@tanstack/react-query";
import type { QueryClient } from "@tanstack/react-query";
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
import { friendWishlistsQuery } from "#/modules/friends/friend-wishes.ts";
import type { NamedFriend } from "#/modules/friends/named-friend.ts";
import { WriteButton } from "#/modules/offline/write-button.tsx";

const isFriendNotFound = Schema.is(FriendNotFound);

const mineOf = (reservations: number, name: string) => {
  if (reservations === 0) {
    return [];
  }

  if (reservations === 1) {
    return [m.friends_remove_warning_mine_one({ name })];
  }

  return [m.friends_remove_warning_mine_many({ count: reservations, name })];
};

const useRemoveFriend = (
  controller: AlertDialogController,
  { displayName: name, handle }: NamedFriend,
  onRemoved: (() => Promise<void>) | undefined
) => {
  const settle = async ({ client }: { readonly client: QueryClient }) => {
    controller.close();
    toast.success(m.friends_removed({ name }));
    await onRemoved?.();
    client.removeQueries({ queryKey: friendWishlistsQuery(handle).queryKey });
    client.removeQueries({
      queryKey: api.wishlists.openFriendWishlist.key(),
    });
    await invalidate({ client }, api.friends.list.key(), api.circles.key());
  };

  return useMutation(
    api.friends.remove.mutationOptions({
      onError: async (error, _variables, _onMutateResult, context) => {
        if (isFriendNotFound(error)) {
          await settle(context);

          return;
        }

        toast.error(m.friends_remove_failed({ name }));
      },
      onSuccess: async (_data, _variables, _onMutateResult, context) => {
        await settle(context);
      },
    })
  );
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

  const remove = useRemoveFriend(controller, friend, onRemoved);

  const cancelled = matchQuery(removal, {
    Error: () => [m.friends_remove_warning()],
    Pending: () => [m.friends_remove_loading()],
    Success: ({ data }) => [
      ...mineOf(data.reservations, name),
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
          disabled={removal.isPending || remove.isPending}
          onClick={() => {
            remove.mutate({ params: { handle } });
          }}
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
