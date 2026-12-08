import { persistedCollectionOptions } from "@tanstack/browser-db-sqlite-persistence";
import { queryCollectionOptions } from "@tanstack/query-db-collection";
import { createCollection } from "@tanstack/react-db";
import { useQueryClient } from "@tanstack/react-query";
import type { QueryClient, QueryFunctionContext } from "@tanstack/react-query";
import { Schema } from "effect";

import { ListedWishlist } from "@zenvie/contracts/wishlists/listed-wishlist";

import { api } from "#/lib/api.ts";
import {
  localPersistence,
  markSynced,
  onEraseLocalCopy,
} from "#/lib/local-database.ts";

/**
 * A Wishlist as the collection keeps it: encoded, a `Date` for its creation,
 * since the copy on the device keeps plain values only.
 */
export type StoredWishlist = typeof ListedWishlist.Encoded;

export const storedWishlist = Schema.encodeSync(ListedWishlist);

const listOptions = () => api.wishlists.list.queryOptions();

type ListContext = QueryFunctionContext<
  ReturnType<typeof listOptions>["queryKey"]
>;

const makeWishlistsCollection = (queryClient: QueryClient) => {
  const options = queryCollectionOptions({
    getKey: (wishlist: StoredWishlist) => wishlist.id,
    queryClient,
    queryFn: async (context: ListContext) => {
      const listed = await listOptions().queryFn(context);
      markSynced(queryClient);

      return listed.map((wishlist) => storedWishlist(wishlist));
    },
    queryKey: listOptions().queryKey,
  });

  const persistence = localPersistence(queryClient);

  return persistence === undefined
    ? createCollection(options)
    : createCollection(
        persistedCollectionOptions({
          ...options,
          id: "wishlists",
          initialRender: { networkTimeoutMs: 0, strategy: "network-first" },
          persistence,
        })
      );
};

type WishlistsCollection = ReturnType<typeof makeWishlistsCollection>;

const collections = new WeakMap<QueryClient, WishlistsCollection>();

/**
 * The User's Wishlists (ADR 0019), one collection per `QueryClient`, read from
 * `api.wishlists.list` under its key and kept on the device once
 * `openLocalCopy` opened a copy. `eraseLocalCopy` drops it.
 */
export const wishlistsCollection = (queryClient: QueryClient) => {
  const existing = collections.get(queryClient);

  if (existing !== undefined) {
    return existing;
  }

  const created = makeWishlistsCollection(queryClient);
  collections.set(queryClient, created);
  onEraseLocalCopy(queryClient, async () => {
    collections.delete(queryClient);
    await created.cleanup({ dependents: true });
  });

  return created;
};

export const useWishlistsCollection = () =>
  wishlistsCollection(useQueryClient());
