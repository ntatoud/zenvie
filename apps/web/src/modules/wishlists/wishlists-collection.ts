import { queryCollectionOptions } from "@tanstack/query-db-collection";
import { createCollection } from "@tanstack/react-db";
import { useQueryClient } from "@tanstack/react-query";
import type { QueryClient, QueryFunctionContext } from "@tanstack/react-query";

import type { ListedWishlist } from "@zenvie/contracts/wishlists/listed-wishlist";

import { api } from "#/lib/api.ts";
import { onEraseLocalCopy } from "#/lib/local-database.ts";

const listOptions = () => api.wishlists.list.queryOptions();

type ListContext = QueryFunctionContext<
  ReturnType<typeof listOptions>["queryKey"]
>;

const makeWishlistsCollection = (queryClient: QueryClient) =>
  createCollection(
    queryCollectionOptions({
      getKey: (wishlist: ListedWishlist) => wishlist.id,
      queryClient,
      queryFn: async (context: ListContext) => [
        ...(await listOptions().queryFn(context)),
      ],
      queryKey: listOptions().queryKey,
    })
  );

type WishlistsCollection = ReturnType<typeof makeWishlistsCollection>;

const collections = new WeakMap<QueryClient, WishlistsCollection>();

/**
 * The User's Wishlists in the browser (ADR 0019), one collection per
 * `QueryClient`, so each test, which mounts its own client, gets its own. It
 * reads `api.wishlists.list` under that query's key, so invalidating the key
 * reads it again. `eraseLocalCopy` drops it on a switch of User.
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
