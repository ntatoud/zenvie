import { queryOptions } from "@tanstack/react-query";

import type { ListedWishlist } from "@zenvie/contracts/wishlists/listed-wishlist";
import { Wishlist } from "@zenvie/contracts/wishlists/wishlist";

import { api } from "#/lib/api.ts";

/** The Wishlist of `id` among `wishlists`, as the Owner's page reads it. */
const findWishlist = (
  wishlists: readonly ListedWishlist[],
  id: string
): Wishlist | null => {
  const found = wishlists.find((each) => each.id === id);

  return found === undefined
    ? null
    : new Wishlist({
        audience: found.audience,
        createdAt: found.createdAt,
        currency: found.currency,
        eventDate: found.eventDate,
        id: found.id,
        name: found.name,
      });
};

/**
 * `null` for an id none of the User's live Wishlists has. Selects from the list
 * of my Wishlists, the one cache entry every Wishlist mutation keeps current, so
 * the page never shows one the list no longer has. A User has at most 20, so
 * reading them all stays cheap.
 */
export const wishlistByIdQueryOptions = (id: string) =>
  queryOptions({
    ...api.wishlists.list.queryOptions(),
    select: (wishlists) => findWishlist(wishlists, id),
  });
