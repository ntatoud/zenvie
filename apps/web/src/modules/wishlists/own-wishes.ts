import { useLiveQuery } from "@tanstack/react-db";
import { Array as Arr, DateTime, Order } from "effect";

import { ArchivedWish } from "@zenvie/contracts/wishlists/archived-wish";
import { OwnedWish } from "@zenvie/contracts/wishlists/wish";

import type { LiveRead } from "#/modules/app/query-states.tsx";
import {
  useWishesCollection,
  wishOf,
} from "#/modules/wishlists/wishes-collection.ts";
import type { KeptWish } from "#/modules/wishlists/wishes-collection.ts";

const latestFirst = <Wish extends { readonly id: string }>(
  at: (wish: Wish) => DateTime.Utc
) =>
  Order.make<Wish>(
    (left, right) =>
      Order.Number(
        DateTime.toEpochMillis(at(right)),
        DateTime.toEpochMillis(at(left))
      ) || Order.String(right.id, left.id)
  );

const NEWEST_FIRST = latestFirst<OwnedWish>(({ createdAt }) => createdAt);

const LAST_ARCHIVED_FIRST = latestFirst<ArchivedWish>(
  ({ archivedAt }) => archivedAt
);

const liveOf = (kept: KeptWish) => {
  const wish = wishOf(kept);

  return wish instanceof OwnedWish ? [wish] : [];
};

const archivedOf = (kept: KeptWish) => {
  const wish = wishOf(kept);

  return wish instanceof ArchivedWish ? [wish] : [];
};

const useKeptWishes = <Wish>(
  wishlistId: string,
  pick: (kept: readonly KeptWish[]) => readonly Wish[]
) => {
  const collection = useWishesCollection(wishlistId);

  const { data, isLoadingError, isReady, isSyncError } =
    useLiveQuery(collection);

  const read: LiveRead<readonly Wish[]> = {
    data: pick(data),
    isLoadingError,
    isReady,
    isSyncError,
  };

  const onRetry = async () => {
    await collection.reload();
  };

  const unsavedIds = new Set(
    data.flatMap(({ id, saved }) => (saved ? [] : [id]))
  );

  const followSaved = (id: string) =>
    data.find(({ addedAs }) => addedAs === id)?.id;

  return { followSaved, onRetry, read, unsavedIds };
};

/**
 * The live Wishes of one of the User's Wishlists from the collection, a
 * change not yet confirmed included, newest first, as the server orders them,
 * and the ids of those the server has not added yet.
 */
export const useLiveWishes = (wishlistId: string) =>
  useKeptWishes(wishlistId, (kept) =>
    Arr.sort(kept.flatMap(liveOf), NEWEST_FIRST)
  );

/** The History of one of the User's Wishlists, the Wish archived last first. */
export const useArchivedWishes = (wishlistId: string) =>
  useKeptWishes(wishlistId, (kept) =>
    Arr.sort(kept.flatMap(archivedOf), LAST_ARCHIVED_FIRST)
  );
