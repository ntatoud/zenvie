import { DateTime, Order } from "effect";

import type { ListedWishlist } from "@zenvie/contracts/wishlists/listed-wishlist";
import { Wishlist } from "@zenvie/contracts/wishlists/wishlist";
import { m } from "@zenvie/i18n/messages";

import type { QueryMessages } from "#/modules/app/query-states.tsx";
import { useLiveWishlists } from "#/modules/wishlists/wishlists-collection.ts";

const UPCOMING = 0;
const UNDATED = 1;
const PAST = 2;

const groupOf = ({ eventDate }: ListedWishlist, today: string) => {
  if (eventDate === null) {
    return UNDATED;
  }

  return eventDate >= today ? UPCOMING : PAST;
};

const byEventDate = (
  left: ListedWishlist,
  right: ListedWishlist,
  group: number
) => {
  if (left.eventDate === null || right.eventDate === null) {
    return 0;
  }

  return group === UPCOMING
    ? Order.String(left.eventDate, right.eventDate)
    : Order.String(right.eventDate, left.eventDate);
};

const newestFirst = (left: ListedWishlist, right: ListedWishlist) =>
  Order.Number(
    DateTime.toEpochMillis(right.createdAt),
    DateTime.toEpochMillis(left.createdAt)
  ) || Order.String(right.id, left.id);

const inServerOrder = (today: string) =>
  Order.make<ListedWishlist>((left, right) => {
    const group = groupOf(left, today);

    return (
      Order.Number(group, groupOf(right, today)) ||
      byEventDate(left, right, group) ||
      newestFirst(left, right)
    );
  });

/** What a read of the User's Wishlists says while it loads or fails. */
export const MY_WISHLISTS_MESSAGES = {
  loadFailed: m.wishlists_list_load_failed,
  loading: m.wishlists_list_loading,
  refreshFailed: m.wishlists_list_refresh_failed,
} satisfies QueryMessages;

/**
 * The User's Wishlists from the collection, a change not yet confirmed
 * included, in the server's order, and how to read them again.
 */
export const useMyWishlists = () =>
  useLiveWishlists(
    inServerOrder(DateTime.formatIsoDateUtc(DateTime.nowUnsafe()))
  );

const asWishlist = (found: ListedWishlist) =>
  new Wishlist({
    audience: found.audience,
    createdAt: found.createdAt,
    currency: found.currency,
    eventDate: found.eventDate,
    id: found.id,
    name: found.name,
  });

/**
 * One of the User's Wishlists from the collection, `null` for an id none of
 * them has, so the page never shows one the list no longer has.
 */
export const useMyWishlist = (id: string) => {
  const { onRetry, read } = useMyWishlists();
  const found = read.data.find((each) => each.id === id);

  return {
    onRetry,
    read: { ...read, data: found === undefined ? null : asWishlist(found) },
  };
};
