import { Layer } from "effect";

import { WishPictureBodyLimitLive } from "#/modules/wishlists/lib/body-limit.ts";
import { FriendWishlists } from "#/modules/wishlists/lib/friend-wishlists.ts";
import { WishlistsHandlers } from "#/modules/wishlists/lib/handlers.ts";
import { Reservations } from "#/modules/wishlists/lib/reservations.ts";
import { SecretWishes } from "#/modules/wishlists/lib/secret-wishes.ts";
import { Wishlists } from "#/modules/wishlists/lib/service.ts";
import { WishPictures } from "#/modules/wishlists/lib/wish-pictures.ts";
import { Wishes } from "#/modules/wishlists/lib/wishes.ts";

export const WishlistsModule = WishlistsHandlers.pipe(
  Layer.provide([
    Wishlists.layer,
    Wishes.layer,
    FriendWishlists.layer,
    Reservations.layer,
    SecretWishes.layer,
    WishPictures.layer,
    WishPictureBodyLimitLive,
  ])
);

export { WishPictures } from "#/modules/wishlists/lib/wish-pictures.ts";

export { wishPictureKey } from "#/modules/wishlists/lib/wish-picture-url.ts";

export { makeWishlistExportQueries } from "#/modules/wishlists/lib/data-export-queries.ts";
