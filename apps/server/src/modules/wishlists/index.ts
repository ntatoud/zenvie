import { Layer } from "effect";

import { FeatureFlags } from "#/modules/feature-flags/index.ts";
import { WishPictures } from "#/modules/wish-pictures/index.ts";
import { WishPictureBodyLimitLive } from "#/modules/wishlists/lib/body-limit.ts";
import { Contributions } from "#/modules/wishlists/lib/contributions.ts";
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
    Contributions.layer,
    FeatureFlags.layer,
    SecretWishes.layer,
    WishPictures.layer,
    WishPictureBodyLimitLive,
  ])
);

export { makeWishlistExportQueries } from "#/modules/wishlists/lib/data-export-queries.ts";
