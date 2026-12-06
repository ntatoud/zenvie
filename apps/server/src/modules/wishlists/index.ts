import { Layer } from "effect";

import { FriendWishlists } from "#/modules/wishlists/lib/friend-wishlists.ts";
import { WishlistsHandlers } from "#/modules/wishlists/lib/handlers.ts";
import { Reservations } from "#/modules/wishlists/lib/reservations.ts";
import { SecretWishes } from "#/modules/wishlists/lib/secret-wishes.ts";
import { Wishlists } from "#/modules/wishlists/lib/service.ts";
import { Wishes } from "#/modules/wishlists/lib/wishes.ts";

export const WishlistsModule = WishlistsHandlers.pipe(
  Layer.provide([
    Wishlists.layer,
    Wishes.layer,
    FriendWishlists.layer,
    Reservations.layer,
    SecretWishes.layer,
  ])
);

/** The Wishlists and Secret Wishes of a Data export; the `me` module reads them. */
export { makeWishlistExportQueries } from "#/modules/wishlists/lib/data-export-queries.ts";
