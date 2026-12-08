import { Schema } from "effect";

import { ListedWishlist } from "@zenvie/contracts/wishlists/listed-wishlist";
import { Wishlist } from "@zenvie/contracts/wishlists/wishlist";

import { api } from "#/lib/api.ts";
import { listCollection } from "#/lib/list-collection.ts";

/**
 * A Wishlist as the collection keeps it: encoded, a `Date` for its creation,
 * since the copy on the device keeps plain values only.
 */
export type StoredWishlist = typeof ListedWishlist.Encoded;

/** The fields of a saved Wishlist, encoded as the collection keeps them. */
export const storedWishlistFields = Schema.encodeSync(Wishlist);

const wishlists = listCollection({
  id: "wishlists",
  listOptions: () => api.wishlists.list.queryOptions(),
  schema: ListedWishlist,
});

export const {
  collectionOf: wishlistsCollection,
  stored: storedWishlist,
  useCollection: useWishlistsCollection,
  useLiveList: useLiveWishlists,
} = wishlists;
