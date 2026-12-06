import { DateTime, Effect, Option, Schema } from "effect";
import { SqlSchema } from "effect/sql";
import { sql } from "kysely";

import {
  DATA_EXPORT_VERSION,
  DataExport,
  ExportedFriend,
  ExportedProfilePicture,
  ExportedSecretWish,
  ExportedSession,
  ExportedUser,
} from "@zenvie/contracts/auth/data-export";
import { PROFILE_PICTURE_TYPE } from "@zenvie/contracts/profile-pictures/profile-picture";
import { executor } from "@zenvie/effect-kysely/kysely";

import { AppUrl } from "#/env.ts";
import { makeWishlistExportQueries } from "#/modules/auth/lib/data-export-wishlists.ts";
import { db } from "#/modules/database/index.ts";
import { makePictureQueries } from "#/modules/profile-pictures/index.ts";
import { makeReservationQueries } from "#/modules/reservations/index.ts";

// yielded keeps a Session's dates as epoch milliseconds.
const fromMillis = (column: string) =>
  sql<Date>`to_timestamp(${sql.ref(column)} / 1000.0)`;

const stillLive = (column: string) =>
  sql<boolean>`${sql.ref(column)} > extract(epoch from now()) * 1000`;

/**
 * The queries of a Data export: what the app keeps about one User. A Session
 * past either expiry is no Session, though yielded has not swept its row yet.
 */
export const makeDataExportQueries = Effect.gen(
  function* makeDataExportQueries() {
    const execute = yield* executor;
    const wishlistExport = yield* makeWishlistExportQueries;
    const pictures = yield* makePictureQueries;
    const reservations = yield* makeReservationQueries;

    const user = SqlSchema.findOne({
      Request: Schema.String,
      Result: ExportedUser,
      execute: (id) =>
        execute(
          db
            .selectFrom("users")
            .select([
              "id",
              "email",
              "handle",
              "displayName",
              "role",
              "createdAt as signedUpAt",
            ])
            .where("id", "=", id)
        ),
    });

    const sessions = SqlSchema.findAll({
      Request: Schema.String,
      Result: ExportedSession,
      execute: (id) =>
        execute(
          db
            .selectFrom("authSessions")
            .select([
              "sessionId as id",
              fromMillis("issuedAt").as("signedInAt"),
              fromMillis("expiresAt").as("expiresAt"),
              fromMillis("absoluteExpiresAt").as("lastsUntil"),
            ])
            .where("subjectId", "=", id)
            .where(stillLive("expiresAt"))
            .where(stillLive("absoluteExpiresAt"))
            .orderBy("issuedAt")
        ),
    });

    // A Friendship holds the pair once, the smaller id first: the Friend is
    // whichever of the two is not the User.
    const friends = SqlSchema.findAll({
      Request: Schema.String,
      Result: ExportedFriend,
      execute: (id) =>
        execute(
          db
            .selectFrom("friendships")
            .innerJoin("users", (join) =>
              join.on((eb) =>
                eb.or([
                  eb.and([
                    eb("friendships.firstUserId", "=", id),
                    eb("users.id", "=", eb.ref("friendships.secondUserId")),
                  ]),
                  eb.and([
                    eb("friendships.secondUserId", "=", id),
                    eb("users.id", "=", eb.ref("friendships.firstUserId")),
                  ]),
                ])
              )
            )
            .select([
              "users.displayName",
              "friendships.createdAt as friendsSince",
              "users.handle",
            ])
            .orderBy("users.handle")
        ),
    });

    const inviteToken = SqlSchema.findOne({
      Request: Schema.String,
      Result: Schema.Struct({ inviteToken: Schema.NullOr(Schema.String) }),
      execute: (id) =>
        execute(
          db.selectFrom("users").select("inviteToken").where("id", "=", id)
        ),
    });

    const secretWishes = SqlSchema.findAll({
      Request: Schema.String,
      Result: ExportedSecretWish,
      execute: (id) =>
        execute(
          db
            .selectFrom("wishes")
            .innerJoin("wishlists", "wishlists.id", "wishes.wishlistId")
            .innerJoin("users", "users.id", "wishlists.ownerId")
            .select((eb) => [
              "wishlists.currency",
              eb
                .or([
                  eb("wishes.deletedAt", "is not", null),
                  eb("wishlists.deletedAt", "is not", null),
                ])
                .as("deleted"),
              "wishes.note",
              "users.handle as ownerHandle",
              "wishes.price",
              "wishes.title",
              "wishes.url",
            ])
            .where("wishes.addedById", "=", id)
            .orderBy("wishes.createdAt")
            .orderBy("wishes.id")
        ),
    });

    /** The User's Invite link, as they copy it; null while they have none. */
    const inviteLink = (id: string) =>
      Effect.all([inviteToken(id), AppUrl]).pipe(
        Effect.map(([{ inviteToken: token }, appUrl]) =>
          token === null ? null : new URL(`/invite/${token}`, appUrl).href
        )
      );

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
        circles: wishlistExport.circlesOf(id),
        exportedAt: DateTime.now,
        friends: friends(id),
        inviteLink: inviteLink(id),
        profilePicture: profilePicture(id),
        reservations: reservations.exportedBy(id),
        secretWishes: secretWishes(id),
        sessions: sessions(id),
        user: user(id),
        wishlists: wishlistExport.wishlistsOf(id),
      }).pipe(Effect.orDie);

      return DataExport.make({
        ...sections,
        format: "zenvie-data-export",
        version: DATA_EXPORT_VERSION,
      });
    });

    return { dataExportOf };
  }
);
