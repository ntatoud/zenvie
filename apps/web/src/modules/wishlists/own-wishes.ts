import { useLiveQuery } from "@tanstack/react-db";
import { Array as Arr, DateTime, Order } from "effect";

import type { ArchivedWish } from "@zenvie/contracts/wishlists/archived-wish";

import type { LiveRead } from "#/modules/app/query-states.tsx";
import {
  asArchivedWish,
  asOwnedWish,
  useWishesCollection,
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

const NEWEST_FIRST = latestFirst<KeptWish>(({ createdAt }) => createdAt);

const LAST_ARCHIVED_FIRST = latestFirst<ArchivedWish>(
  ({ archivedAt }) => archivedAt
);

const archivedOf = (kept: KeptWish) =>
  kept.archiveReason === null || kept.archivedAt === null
    ? []
    : [asArchivedWish(kept, kept.archiveReason, kept.archivedAt)];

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

  return { onRetry, read };
};

/**
 * The live Wishes of one of the User's Wishlists from the collection, a
 * change not yet confirmed included, newest first, as the server orders them.
 */
export const useLiveWishes = (wishlistId: string) =>
  useKeptWishes(wishlistId, (kept) =>
    Arr.sort(
      kept.filter(({ archivedAt }) => archivedAt === null),
      NEWEST_FIRST
    ).map(asOwnedWish)
  );

/** The History of one of the User's Wishlists, the Wish archived last first. */
export const useArchivedWishes = (wishlistId: string) =>
  useKeptWishes(wishlistId, (kept) =>
    Arr.sort(kept.flatMap(archivedOf), LAST_ARCHIVED_FIRST)
  );
