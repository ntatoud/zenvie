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
import { ProfilePictures } from "#/modules/profile-pictures/index.ts";
import {
  makeContributionQueries,
  makeContributorQueries,
  makeReservationQueries,
  makeReserverQueries,
} from "#/modules/reservations/index.ts";
import { makeWishlistExportQueries } from "#/modules/wishlists/index.ts";

export const makeMeQueries = Effect.gen(function* makeMeQueries() {
  const accounts = yield* Accounts;
  const circles = yield* makeCircleExportQueries;
  const friends = yield* makeFriendExportQueries;
  const pictures = yield* ProfilePictures;
  const reservations = yield* makeReservationQueries;
  const contributions = yield* makeContributionQueries;
  const wishlists = yield* makeWishlistExportQueries;

  const profilePicture = (id: string) =>
    pictures.urlOf(id).pipe(
      Effect.map(
        Option.match({
          onNone: () => null,
          onSome: (url) =>
            ExportedProfilePicture.make({
              mediaType: PROFILE_PICTURE_TYPE,
              url,
            }),
        })
      )
    );

  const dataExportOf = Effect.fn("DataExport.of")(function* dataExportOf(
    id: string
  ) {
    const sections = yield* Effect.all({
      circles: circles.circlesOf(id),
      contributions: contributions.exportedBy(id),
      exportedAt: DateTime.now,
      friendRequests: friends.friendRequestsOf(id),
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
    contributorsOf: (yield* makeContributorQueries).contributorsOfOwner,
    dataExportOf,
    endedWithReserver: (yield* makeContributorQueries).endedWithReserver,
    reserversOf: (yield* makeReserverQueries).reserversOfOwner,
  };
});
