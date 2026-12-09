import { useLiveQuery } from "@tanstack/react-db";
import { useQueryClient } from "@tanstack/react-query";

import type { LiveRead } from "#/modules/app/query-states.tsx";
import {
  friendWishlistCollection,
  friendWishlistsCollection,
  friendWishlistsOf,
  openedFriendWishlistOf,
  savedIdOf,
  unsavedIdsOf,
} from "#/modules/friends/friend-wishlists-collection.ts";

const liveReadOf = <Data>(
  collection: { readonly reload: () => Promise<void> },
  status: Omit<LiveRead<unknown>, "data">,
  data: Data
) => {
  const read: LiveRead<Data> = {
    data,
    isLoadingError: status.isLoadingError,
    isReady: status.isReady,
    isSyncError: status.isSyncError,
  };

  const onRetry = async () => {
    await collection.reload();
  };

  return { onRetry, read };
};

/**
 * A Friend and their Wishlists from the collection, `null` once the Friend is
 * out of reach, and how to read them again. `handle` is one `friendHandle`
 * returned.
 */
export const useFriendWishlists = (handle: string) => {
  const collection = friendWishlistsCollection(useQueryClient(), handle);
  const live = useLiveQuery(collection);

  return liveReadOf(collection, live, friendWishlistsOf(live.data));
};

/**
 * One of a Friend's Wishlists from the collection, a change not yet confirmed
 * included, `null` once out of reach; how to read it again; the ids of the
 * Secret Wishes the server has not added yet, and the id one got once added.
 * `handle` is one `friendHandle` returned, and `wishlistId` names a Wishlist.
 */
export const useOpenedFriendWishlist = (handle: string, wishlistId: string) => {
  const collection = friendWishlistCollection(
    useQueryClient(),
    handle,
    wishlistId
  );

  const live = useLiveQuery(collection);

  return {
    ...liveReadOf(collection, live, openedFriendWishlistOf(live.data)),
    followSaved: savedIdOf,
    unsavedIds: unsavedIdsOf(live.data),
  };
};
