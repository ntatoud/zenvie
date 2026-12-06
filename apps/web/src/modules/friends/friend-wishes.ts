import { useMutation } from "@tanstack/react-query";
import type { MutationFunctionContext } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { Schema } from "effect";

import { FriendNotFound } from "@zenvie/contracts/friends/friend";
import type {
  FriendWish,
  OpenedFriendWishlist,
} from "@zenvie/contracts/wishlists/friend-wishlist";
import {
  ReservationNotFound,
  WishAlreadyReserved,
  WishArchived,
} from "@zenvie/contracts/wishlists/reservation";
import { WishNotFound } from "@zenvie/contracts/wishlists/wish";
import { WishlistId } from "@zenvie/contracts/wishlists/wishlist";
import { m } from "@zenvie/i18n/messages";
import { toast } from "@zenvie/ui/toast";

import { api } from "#/lib/api.ts";
import { invalidate } from "#/lib/invalidate.ts";

/** The Wishes of a Friend's Wishlist, split by Reservation, each in its order. */
export const splitByReservation = (wishes: readonly FriendWish[]) => ({
  available: wishes.filter(({ reservation }) => reservation === null),
  reserved: wishes.filter(({ reservation }) => reservation !== null),
});

const isFriendNotFound = Schema.is(FriendNotFound);

const MAX_RETRIES = 3;

/** The query of a Friend and their Wishlists, by their Handle. */
export const friendWishlistsQuery = (handle: string) =>
  api.wishlists.friendWishlists.queryOptions({
    input: { params: { handle } },
    // A 404 stays a 404: only a failed request is worth another try.
    retry: (failures, error) =>
      !isFriendNotFound(error) && failures < MAX_RETRIES,
  });

/**
 * Whether a Wishlist id from the URL can name one. One that cannot is not
 * asked for: the client would refuse to encode it, never a 404.
 */
export const isWishlistId = Schema.is(WishlistId);

/** The query of one of a Friend's Wishlists, for the page and its title alike. */
export const friendWishlistQuery = (handle: string, wishlistId: string) =>
  api.wishlists.openFriendWishlist.queryOptions({
    enabled: isWishlistId(wishlistId),
    input: { params: { handle, id: wishlistId } },
    // A 404 stays a 404: only a failed request is worth another try.
    retry: (failures, error) =>
      !isFriendNotFound(error) && failures < MAX_RETRIES,
  });

/** The heading of a Friend's Wishlist: its name, under it whose it is. */
export const friendWishlistHeading = ({
  owner,
  wishlist,
}: typeof OpenedFriendWishlist.Type) => ({
  subtitle: m.friends_wishlist_subtitle({
    handle: owner.handle,
    name: owner.displayName,
  }),
  title: wishlist.name,
});

/** Leaves a Friend's page for the Friends, once they are removed and it is out of reach. */
export const useLeaveToFriends = () => {
  const navigate = useNavigate();

  return async () => {
    await navigate({ to: "/friends" });
  };
};

/**
 * What a Reservation mutation reads again once it succeeds or is refused as
 * stale: every Friend's Wishlist, and Reserved.
 */
export const RESERVATION_KEYS = [
  api.wishlists.openFriendWishlist.key(),
  api.wishlists.reserved.key(),
] as const;

/**
 * A Reservation refused because the page is out of date: someone reserved
 * the Wish first, or it left the Wishlist. The page then reads the Wishlist
 * again, with a toast saying why.
 */
const StaleRefusalSchema = Schema.Union([
  WishAlreadyReserved,
  WishArchived,
  WishNotFound,
  ReservationNotFound,
]);

export const isStaleRefusal = Schema.is(StaleRefusalSchema);

export type StaleRefusal = typeof StaleRefusalSchema.Type;

/** What the toast of a stale refusal says. */
const staleRefusalMessage = ({ _tag: tag }: StaleRefusal): string =>
  tag === "WishAlreadyReserved"
    ? m.friends_wish_already_reserved_toast()
    : m.friends_wish_gone_toast();

/**
 * Answers a Reservation mutation refused as stale, from its `onError`: a
 * toast says why, and every Friend's Wishlist is read again.
 */
export const settleStaleRefusal = async (
  refusal: StaleRefusal,
  context: Pick<MutationFunctionContext, "client">
): Promise<void> => {
  toast.error(staleRefusalMessage(refusal));
  await invalidate(context, ...RESERVATION_KEYS);
};

/**
 * Cancels the Reservation of a Wish: a toast says it is done, and every
 * Friend's Wishlist is read again. Refused as stale, see `settleStaleRefusal`.
 */
export const useCancelReservation = () =>
  useMutation(
    api.wishlists.cancelReservation.mutationOptions({
      onError: async (error, _variables, _onMutateResult, context) => {
        if (isStaleRefusal(error)) {
          await settleStaleRefusal(error, context);
        } else {
          toast.error(m.friends_wish_cancel_failed());
        }
      },
      onSuccess: async (_data, _variables, _onMutateResult, context) => {
        toast.success(m.friends_wish_cancelled_toast());
        await invalidate(context, ...RESERVATION_KEYS);
      },
    })
  );
