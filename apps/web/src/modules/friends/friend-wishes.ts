import { useNavigate } from "@tanstack/react-router";
import { Schema } from "effect";

import {
  ContributionNotFound,
  OwnReservation,
} from "@zenvie/contracts/wishlists/contribution";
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

import { api } from "#/lib/api.ts";

export const splitByReservation = (wishes: readonly FriendWish[]) => ({
  available: wishes.filter(({ reservation }) => reservation === null),
  reserved: wishes.filter(({ reservation }) => reservation !== null),
});

/**
 * Whether a Wishlist id from the URL can name one. One that cannot is not
 * asked for: the client would refuse to encode it, never a 404.
 */
export const isWishlistId = Schema.is(WishlistId);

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

const isStaleRefusal = Schema.is(
  Schema.Union([
    WishAlreadyReserved,
    WishArchived,
    WishNotFound,
    ReservationNotFound,
    ContributionNotFound,
    OwnReservation,
  ])
);

/**
 * The toast of a change to a Friend's Wishlist the server refused, from the
 * `_tag` of its refusal: someone reserved the Wish first, its Reservation
 * closed to sharing, it is gone, or `failed` for any other.
 */
export const refusalMessage =
  (failed: () => string) => (refusalTag: string | undefined) => {
    if (refusalTag === "WishAlreadyReserved") {
      return m.friends_wish_already_reserved_toast();
    }

    if (refusalTag === "NotOpenToSharing") {
      return m.friends_contribution_closed_toast();
    }

    if (refusalTag === "AlreadyContributing") {
      return m.friends_contribution_already_toast();
    }

    if (refusalTag === "AbovePurchasePrice") {
      return m.friends_contribution_above_price_toast();
    }

    return isStaleRefusal({ _tag: refusalTag })
      ? m.friends_wish_gone_toast()
      : failed();
  };
