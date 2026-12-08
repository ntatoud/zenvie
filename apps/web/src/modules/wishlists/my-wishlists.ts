import { useLiveQuery } from "@tanstack/react-db";
import { Array as Arr, DateTime, Order, Schema } from "effect";

import { ListedWishlist } from "@zenvie/contracts/wishlists/listed-wishlist";
import { Wishlist } from "@zenvie/contracts/wishlists/wishlist";

import type { LiveRead } from "#/modules/app/query-states.tsx";
import { useWishlistsCollection } from "#/modules/wishlists/wishlists-collection.ts";

const decodeStored = Schema.decodeSync(ListedWishlist);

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

const inServerOrder = (wishlists: readonly ListedWishlist[], today: string) =>
  Arr.sort(
    wishlists,
    Order.make<ListedWishlist>((left, right) => {
      const group = groupOf(left, today);

      return (
        Order.Number(group, groupOf(right, today)) ||
        byEventDate(left, right, group) ||
        newestFirst(left, right)
      );
    })
  );

/**
 * The User's Wishlists from the collection, a change not yet confirmed
 * included, in the server's order, and how to read them again.
 */
export const useMyWishlists = () => {
  const collection = useWishlistsCollection();

  const { data, isLoadingError, isReady, isSyncError } = useLiveQuery(
    () => collection
  );

  const read: LiveRead<readonly ListedWishlist[]> = {
    data: inServerOrder(
      (data ?? []).map((stored) => decodeStored(stored)),
      DateTime.formatIsoDateUtc(DateTime.nowUnsafe())
    ),
    isLoadingError,
    isReady,
    isSyncError,
  };

  const onRetry = async () => {
    await collection.reload();
  };

  return { onRetry, read };
};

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
