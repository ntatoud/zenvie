import { useLiveQuery } from "@tanstack/react-db";
import { useQueryClient } from "@tanstack/react-query";

import type { LiveRead } from "#/modules/app/query-states.tsx";
import {
  friendWishlistCollection,
  friendWishlistsCollection,
  friendWishlistsOf,
  openedFriendWishlistOf,
} from "#/modules/friends/friend-wishlists-collection.ts";

/**
 * A Friend and their Wishlists from the collection, `null` once the Friend is
 * out of reach, and how to read them again.
 */
export const useFriendWishlists = (handle: string) => {
  const collection = friendWishlistsCollection(useQueryClient(), handle);

  const { data, isLoadingError, isReady, isSyncError } =
    useLiveQuery(collection);

  const read: LiveRead<ReturnType<typeof friendWishlistsOf>> = {
    data: friendWishlistsOf(data),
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
 * One of a Friend's Wishlists from the collection, `null` once out of reach,
 * and how to read it again. `wishlistId` must name a Wishlist.
 */
export const useOpenedFriendWishlist = (handle: string, wishlistId: string) => {
  const collection = friendWishlistCollection(
    useQueryClient(),
    handle,
    wishlistId
  );

  const { data, isLoadingError, isReady, isSyncError } =
    useLiveQuery(collection);

  const read: LiveRead<ReturnType<typeof openedFriendWishlistOf>> = {
    data: openedFriendWishlistOf(data),
    isLoadingError,
    isReady,
    isSyncError,
  };

  const onRetry = async () => {
    await collection.reload();
  };

  return { onRetry, read };
};
