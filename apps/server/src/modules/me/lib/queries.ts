import { DateTime, Effect, Option } from "effect";

import {
  DATA_EXPORT_VERSION,
  DataExport,
  ExportedProfilePicture,
} from "@zenvie/contracts/auth/data-export";
import { PROFILE_PICTURE_TYPE } from "@zenvie/contracts/profile-pictures/profile-picture";

import { Accounts } from "#/modules/auth/index.ts";
import { makeCircleExportQueries } from "#/modules/circles/index.ts";
import { makeFriendExportQueries } from "#/modules/friends/index.ts";
import { makePictureQueries } from "#/modules/profile-pictures/index.ts";
import {
  makeReservationQueries,
  makeReserverQueries,
} from "#/modules/reservations/index.ts";
import { makeWishlistExportQueries } from "#/modules/wishlists/index.ts";

/**
 * The queries of the `me` module: the Data export, assembled from the part
 * each module keeps, and who holds a Reservation on the User's Wishlists.
 */
export const makeMeQueries = Effect.gen(function* makeMeQueries() {
  const accounts = yield* Accounts;
  const circles = yield* makeCircleExportQueries;
  const friends = yield* makeFriendExportQueries;
  const pictures = yield* makePictureQueries;
  const reservations = yield* makeReservationQueries;
  const wishlists = yield* makeWishlistExportQueries;

  const profilePicture = (id: string) =>
    pictures.currentBytesOf(id).pipe(
      Effect.map(
        Option.match({
          onNone: () => null,
          onSome: ({ bytes }) =>
            ExportedProfilePicture.make({
              base64: bytes,
              mediaType: PROFILE_PICTURE_TYPE,
            }),
        })
      )
    );

  /** The Data export of the User `id`, made now. */
  const dataExportOf = Effect.fn("DataExport.of")(function* dataExportOf(
    id: string
  ) {
    const sections = yield* Effect.all({
      circles: circles.circlesOf(id),
      exportedAt: DateTime.now,
      friends: friends.friendsOf(id),
      inviteLink: friends.inviteLinkOf(id),
      profilePicture: profilePicture(id),
      reservations: reservations.exportedBy(id),
      secretWishes: wishlists.secretWishesOf(id),
      sessions: accounts.sessionsOf(id),
      user: accounts.detailsOf(id),
      wishlists: wishlists.wishlistsOf(id),
    }).pipe(Effect.orDie);

    return DataExport.make({
      ...sections,
      format: "zenvie-data-export",
      version: DATA_EXPORT_VERSION,
    });
  });

  return {
    dataExportOf,
    reserversOf: (yield* makeReserverQueries).reserversOfOwner,
  };
});
