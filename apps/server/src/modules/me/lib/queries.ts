import { DateTime, Effect, Option, Schema } from "effect";
import { SqlSchema } from "effect/sql";

import {
  DATA_EXPORT_VERSION,
  DataExport,
  ExportedProfilePicture,
} from "@zenvie/contracts/auth/data-export";
import { FindableByName } from "@zenvie/contracts/me/findable-by-name";
import { PROFILE_PICTURE_TYPE } from "@zenvie/contracts/profile-pictures/profile-picture";
import { executor } from "@zenvie/effect-kysely/kysely";

import { Accounts } from "#/modules/auth/index.ts";
import { makeCircleExportQueries } from "#/modules/circles/index.ts";
import { db } from "#/modules/database/index.ts";
import { makeFriendExportQueries } from "#/modules/friends/index.ts";
import { ProfilePictures } from "#/modules/profile-pictures/index.ts";
import {
  makeReservationQueries,
  makeReserverQueries,
} from "#/modules/reservations/index.ts";
import { makeWishlistExportQueries } from "#/modules/wishlists/index.ts";

const makeFindableByNameQueries = Effect.gen(
  function* makeFindableByNameQueries() {
    const execute = yield* executor;

    const findableByNameOf = SqlSchema.findOne({
      Request: Schema.String,
      Result: FindableByName,
      execute: (id) =>
        execute(
          db.selectFrom("users").select("findableByName").where("id", "=", id)
        ),
    });

    const setFindableByName = SqlSchema.findOne({
      Request: Schema.Struct({ ...FindableByName.fields, id: Schema.String }),
      Result: FindableByName,
      execute: ({ findableByName, id }) =>
        execute(
          db
            .updateTable("users")
            .set({ findableByName })
            .where("id", "=", id)
            .returning("findableByName")
        ),
    });

    return {
      findableByNameOf: (id: string) =>
        findableByNameOf(id).pipe(
          Effect.orDie,
          Effect.withSpan("Me.findableByNameOf")
        ),
      setFindableByName: (id: string, findableByName: boolean) =>
        setFindableByName({ findableByName, id }).pipe(
          Effect.orDie,
          Effect.withSpan("Me.setFindableByName")
        ),
    };
  }
);

export const makeMeQueries = Effect.gen(function* makeMeQueries() {
  const accounts = yield* Accounts;
  const circles = yield* makeCircleExportQueries;
  const friends = yield* makeFriendExportQueries;
  const pictures = yield* ProfilePictures;
  const reservations = yield* makeReservationQueries;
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
    ...(yield* makeFindableByNameQueries),
    reserversOf: (yield* makeReserverQueries).reserversOfOwner,
  };
});
