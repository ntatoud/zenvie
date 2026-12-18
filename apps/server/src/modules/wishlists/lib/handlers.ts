import { Effect } from "effect";
import { HttpApiBuilder } from "effect/http-api";

import { Api } from "@zenvie/contracts/api";
import { CurrentUser } from "@zenvie/contracts/auth/current-user";
import type { FeatureFlag } from "@zenvie/contracts/feature-flags/feature-flag";

import { FeatureFlags } from "#/modules/feature-flags/index.ts";
import { WishPictures } from "#/modules/wish-pictures/index.ts";
import { Contributions } from "#/modules/wishlists/lib/contributions.ts";
import { FriendWishlists } from "#/modules/wishlists/lib/friend-wishlists.ts";
import { Reservations } from "#/modules/wishlists/lib/reservations.ts";
import { SecretWishes } from "#/modules/wishlists/lib/secret-wishes.ts";
import { Wishlists } from "#/modules/wishlists/lib/service.ts";
import { Wishes } from "#/modules/wishlists/lib/wishes.ts";

const asUser = <A, E, R>(run: (id: string) => Effect.Effect<A, E, R>) =>
  CurrentUser.use(({ id }) => run(id));

export const WishlistsHandlers = HttpApiBuilder.group(
  Api,
  "wishlists",
  Effect.fn(function* WishlistsHandlers(handlers) {
    const wishlists = yield* Wishlists;
    const wishes = yield* Wishes;
    const friendWishlists = yield* FriendWishlists;
    const reservations = yield* Reservations;
    const secretWishes = yield* SecretWishes;
    const pictures = yield* WishPictures;
    const contributions = yield* Contributions;
    const flags = yield* FeatureFlags;

    const withFlag =
      (flag: typeof FeatureFlag.Type) =>
      <A, E, R>(run: (id: string) => Effect.Effect<A, E, R>) =>
        flags.requireOn(flag).pipe(Effect.andThen(asUser(run)));

    const withContributions = withFlag("contributions");

    return handlers.handleAll({
      addSecretWish: ({ params, payload }) =>
        asUser((id) => secretWishes.add(id, params.handle, params.id, payload)),
      addWish: ({ params, payload }) =>
        asUser((id) => wishes.add(id, params.id, payload)),
      archiveWish: ({ params, payload }) =>
        asUser((id) => wishes.archive(id, params.id, payload.reason)),
      cancelReservation: ({ params }) =>
        asUser((id) => reservations.cancel(id, params.id)),
      changeCurrency: ({ params, payload }) =>
        asUser((id) =>
          wishlists.changeCurrency(id, params.id, payload.currency)
        ),
      contribute: ({ params, payload }) =>
        withContributions((id) =>
          contributions.contribute(id, params.id, payload)
        ),
      copySecretWishPicture: ({ params, payload }) =>
        asUser((userId) =>
          pictures.copy(
            { secret: true, userId, wishId: params.id },
            payload.address
          )
        ),
      copyWish: ({ params, payload }) =>
        withFlag("copy-wish")((id) =>
          wishes.copy(id, params.id, payload.wishlistId)
        ),
      copyWishPicture: ({ params, payload }) =>
        asUser((userId) =>
          pictures.copy(
            { secret: false, userId, wishId: params.id },
            payload.address
          )
        ),
      create: ({ payload }) => asUser((id) => wishlists.create(id, payload)),
      delete: ({ params }) => asUser((id) => wishlists.delete(id, params.id)),
      deleteSecretWish: ({ params }) =>
        asUser((id) => secretWishes.delete(id, params.id)),
      deleteWish: ({ params }) => asUser((id) => wishes.delete(id, params.id)),
      dismissReservation: ({ params }) =>
        asUser((id) => reservations.dismiss(id, params.id)),
      editContribution: ({ params, payload }) =>
        withContributions((id) => contributions.edit(id, params.id, payload)),
      editReservation: ({ params, payload }) =>
        asUser((id) =>
          reservations.editComment(id, params.id, payload.comment)
        ),
      editSecretWish: ({ params, payload }) =>
        asUser((id) => secretWishes.edit(id, params.id, payload)),
      editWish: ({ params, payload }) =>
        asUser((id) => wishes.edit(id, params.id, payload)),
      friendWishlists: ({ params }) =>
        asUser((id) => friendWishlists.list(id, params.handle)),
      history: ({ params }) => asUser((id) => wishes.archived(id, params.id)),
      list: () => asUser((id) => wishlists.list(id)),
      openFriendWishlist: ({ params }) =>
        asUser((id) => friendWishlists.open(id, params.handle, params.id)),
      removeSecretWishPicture: ({ params }) =>
        asUser((userId) =>
          pictures.remove({ secret: true, userId, wishId: params.id })
        ),
      removeWishPicture: ({ params }) =>
        asUser((userId) =>
          pictures.remove({ secret: false, userId, wishId: params.id })
        ),
      rename: ({ params, payload }) =>
        asUser((id) => wishlists.rename(id, params.id, payload.name)),
      reserveWish: ({ params, payload }) =>
        asUser((id) => reservations.reserve(id, params.id, payload)),
      reserved: () => asUser((id) => reservations.reserved(id)),
      restoreWish: ({ params }) =>
        asUser((id) => wishes.restore(id, params.id)),
      setAudience: ({ params, payload }) =>
        asUser((id) => wishlists.setAudience(id, params.id, payload.audience)),
      setEventDate: ({ params, payload }) =>
        asUser((id) =>
          wishlists.setEventDate(id, params.id, payload.eventDate)
        ),
      setPurchasePrice: ({ params, payload }) =>
        withContributions((id) =>
          contributions.setPurchasePrice(id, params.id, payload.purchasePrice)
        ),
      setReservationSharing: ({ params, payload }) =>
        withContributions((id) =>
          contributions.setSharing(id, params.id, payload.openToSharing)
        ),
      setSecretWishPicture: ({ params, payload }) =>
        asUser((userId) =>
          pictures.set({ secret: true, userId, wishId: params.id }, payload)
        ),
      setWishPicture: ({ params, payload }) =>
        asUser((userId) =>
          pictures.set({ secret: false, userId, wishId: params.id }, payload)
        ),
      wishes: ({ params }) => asUser((id) => wishes.live(id, params.id)),
      withdrawContribution: ({ params }) =>
        withContributions((id) => contributions.withdraw(id, params.id)),
    });
  })
);
