import { Effect, Schema, Struct } from "effect";
import { SqlSchema } from "effect/sql";

import {
  ExportedSecretWish,
  ExportedWish,
} from "@zenvie/contracts/auth/data-export";
import type {
  ExportedAudience,
  ExportedFriendName,
} from "@zenvie/contracts/auth/data-export";
import { ArchiveReason } from "@zenvie/contracts/wishlists/archived-wish";
import { AudienceKind } from "@zenvie/contracts/wishlists/audience";
import { executor } from "@zenvie/effect-kysely/kysely";

import {
  db,
  FriendNameRow,
  groupBy,
  toFriendName,
} from "#/modules/database/index.ts";
import { eventDateColumn } from "#/modules/wishlists/lib/queries.ts";
import { makeWishPictureUrl } from "#/modules/wishlists/lib/wish-picture-url.ts";

const WishlistRow = Schema.Struct({
  audience: AudienceKind,
  createdAt: Schema.DateTimeUtcFromDate,
  currency: Schema.String,
  eventDate: Schema.NullOr(Schema.String),
  id: Schema.String,
  name: Schema.String,
});

const WishRow = Schema.Struct({
  ...Struct.omit(ExportedWish.fields, ["archived", "pictureUrl"]),
  archiveReason: Schema.NullOr(ArchiveReason),
  archivedAt: Schema.NullOr(Schema.DateTimeUtcFromDate),
  groupId: Schema.String,
  id: Schema.String,
  pictureHash: Schema.NullOr(Schema.String),
});

const SecretWishRow = Schema.Struct({
  ...Struct.omit(ExportedSecretWish.fields, ["pictureUrl"]),
  id: Schema.String,
  pictureHash: Schema.NullOr(Schema.String),
});

type WithPictureUrl = Effect.Success<typeof makeWishPictureUrl>;

const NamedRow = Schema.Struct({ groupId: Schema.String, name: Schema.String });

const toWish = (withPictureUrl: WithPictureUrl) => (row: typeof WishRow.Type) =>
  ExportedWish.make({
    archived:
      row.archivedAt === null || row.archiveReason === null
        ? null
        : { archivedAt: row.archivedAt, reason: row.archiveReason },
    createdAt: row.createdAt,
    imageUrl: row.imageUrl,
    note: row.note,
    pictureUrl: withPictureUrl(row).pictureUrl,
    price: row.price,
    title: row.title,
    url: row.url,
  });

const toSecretWish =
  (withPictureUrl: WithPictureUrl) => (row: typeof SecretWishRow.Type) => {
    const { id: _id, ...wish } = withPictureUrl(row);

    return ExportedSecretWish.make(wish);
  };

const audienceOf = (
  kind: typeof AudienceKind.Type,
  circles: readonly string[],
  friends: readonly (typeof ExportedFriendName.Type)[]
) => {
  if (kind !== "some") {
    return { kind } satisfies typeof ExportedAudience.Type;
  }

  return circles.length + friends.length === 0
    ? ({ kind: "only-me" } satisfies typeof ExportedAudience.Type)
    : ({ circles, friends, kind } satisfies typeof ExportedAudience.Type);
};

const liveWishlists = (ownerId: string) =>
  db
    .selectFrom("wishlists")
    .where("wishlists.ownerId", "=", ownerId)
    .where("wishlists.deletedAt", "is", null);

export const makeWishlistExportQueries = Effect.gen(
  function* makeWishlistExportQueries() {
    const execute = yield* executor;
    const withPictureUrl = yield* makeWishPictureUrl;

    const wishlists = SqlSchema.findAll({
      Request: Schema.String,
      Result: WishlistRow,
      execute: (ownerId) =>
        execute(
          liveWishlists(ownerId)
            .select([
              "id",
              "name",
              "currency",
              "audience",
              "createdAt",
              eventDateColumn,
            ])
            .orderBy("createdAt")
            .orderBy("id")
        ),
    });

    const wishes = SqlSchema.findAll({
      Request: Schema.String,
      Result: WishRow,
      execute: (ownerId) =>
        execute(
          liveWishlists(ownerId)
            .innerJoin("wishes", "wishes.wishlistId", "wishlists.id")
            .where("wishes.deletedAt", "is", null)
            .where("wishes.addedById", "is", null)
            .select([
              "wishes.wishlistId as groupId",
              "wishes.id",
              "wishes.pictureHash",
              "wishes.title",
              "wishes.url",
              "wishes.imageUrl",
              "wishes.price",
              "wishes.note",
              "wishes.createdAt",
              "wishes.archivedAt",
              "wishes.archiveReason",
            ])
            .orderBy("wishes.createdAt")
            .orderBy("wishes.id")
        ),
    });

    const audienceCircles = SqlSchema.findAll({
      Request: Schema.String,
      Result: NamedRow,
      execute: (ownerId) =>
        execute(
          liveWishlists(ownerId)
            .innerJoin(
              "wishlistAudienceCircles",
              "wishlistAudienceCircles.wishlistId",
              "wishlists.id"
            )
            .innerJoin(
              "circles",
              "circles.id",
              "wishlistAudienceCircles.circleId"
            )
            .select(["wishlists.id as groupId", "circles.name"])
            .orderBy("circles.name")
        ),
    });

    const audienceFriends = SqlSchema.findAll({
      Request: Schema.String,
      Result: FriendNameRow,
      execute: (ownerId) =>
        execute(
          liveWishlists(ownerId)
            .innerJoin(
              "wishlistAudienceFriends",
              "wishlistAudienceFriends.wishlistId",
              "wishlists.id"
            )
            .innerJoin("users", "users.id", "wishlistAudienceFriends.friendId")
            .select([
              "wishlists.id as groupId",
              "users.handle",
              "users.displayName",
            ])
            .orderBy("users.handle")
        ),
    });

    const secretWishesOf = SqlSchema.findAll({
      Request: Schema.String,
      Result: SecretWishRow,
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
              "wishes.id",
              "wishes.note",
              "wishes.pictureHash",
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

    const wishlistsOf = Effect.fn("DataExport.wishlistsOf")(
      function* wishlistsOf(ownerId: string) {
        const [lists, wishRows, circleRows, friendRows] = yield* Effect.all([
          wishlists(ownerId),
          wishes(ownerId),
          audienceCircles(ownerId),
          audienceFriends(ownerId),
        ]);

        const wishesOf = groupBy(wishRows, toWish(withPictureUrl));

        const circlesOf = groupBy(circleRows, ({ name }) => name);
        const friendsOf = groupBy(friendRows, toFriendName);

        return lists.map((list) => ({
          audience: audienceOf(
            list.audience,
            circlesOf(list.id),
            friendsOf(list.id)
          ),
          createdAt: list.createdAt,
          currency: list.currency,
          eventDate: list.eventDate,
          name: list.name,
          wishes: wishesOf(list.id),
        }));
      }
    );

    return {
      secretWishesOf: (userId: string) =>
        secretWishesOf(userId).pipe(
          Effect.map((rows) => rows.map(toSecretWish(withPictureUrl)))
        ),
      wishlistsOf,
    };
  }
);
