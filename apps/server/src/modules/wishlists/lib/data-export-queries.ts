import { Effect, Schema, Struct } from "effect";
import { SqlSchema } from "effect/sql";

import {
  ExportedFriendName,
  ExportedSecretWish,
  ExportedWish,
} from "@zenvie/contracts/auth/data-export";
import type {
  ExportedAudience,
  ExportedWishlist,
} from "@zenvie/contracts/auth/data-export";
import { ArchiveReason } from "@zenvie/contracts/wishlists/archived-wish";
import { AudienceKind } from "@zenvie/contracts/wishlists/audience";
import { executor } from "@zenvie/effect-kysely/kysely";

import { db, groupBy } from "#/modules/database/index.ts";
import { eventDateColumn } from "#/modules/wishlists/lib/queries.ts";

const WishlistRow = Schema.Struct({
  audience: AudienceKind,
  createdAt: Schema.DateTimeUtcFromDate,
  currency: Schema.String,
  eventDate: Schema.NullOr(Schema.String),
  id: Schema.String,
  name: Schema.String,
});

/** A Wish as exported, its archive flat as the table keeps it. */
const WishRow = Schema.Struct({
  ...Struct.omit(ExportedWish.fields, ["archived"]),
  archiveReason: Schema.NullOr(ArchiveReason),
  archivedAt: Schema.NullOr(Schema.DateTimeUtcFromDate),
  groupId: Schema.String,
});

/** A name or a User, under the id of the Wishlist whose Audience holds it. */
const NamedRow = Schema.Struct({ groupId: Schema.String, name: Schema.String });

const FriendRow = Schema.Struct({
  ...ExportedFriendName.fields,
  groupId: Schema.String,
});

const toFriend = ({ displayName, handle }: typeof FriendRow.Type) =>
  ExportedFriendName.make({ displayName, handle });

const toWish = (row: typeof WishRow.Type) =>
  ExportedWish.make({
    archived:
      row.archivedAt === null || row.archiveReason === null
        ? null
        : { archivedAt: row.archivedAt, reason: row.archiveReason },
    createdAt: row.createdAt,
    imageUrl: row.imageUrl,
    note: row.note,
    price: row.price,
    title: row.title,
    url: row.url,
  });

/**
 * A Some naming nobody, as racing deletes can leave it (ADR 0010), is Only
 * me: the rule `audienceColumn` (`audiences/lib/audience-queries.ts`) applies
 * for the app, so a change to it lands in both.
 */
const audienceOf = (
  kind: typeof AudienceKind.Type,
  circles: readonly string[],
  friends: readonly (typeof ExportedFriendName.Type)[]
): typeof ExportedAudience.Type => {
  if (kind !== "some") {
    return { kind };
  }

  return circles.length + friends.length === 0
    ? { kind: "only-me" }
    : { circles, friends, kind };
};

const liveWishlists = (ownerId: string) =>
  db
    .selectFrom("wishlists")
    .where("wishlists.ownerId", "=", ownerId)
    .where("wishlists.deletedAt", "is", null);

/**
 * The queries of the Wishlists part of a Data export: what the User sees of
 * their own Wishlists, where a Wishlist or a Wish deleted, a Secret Wish a
 * Friend added and every Reservation stay out; and the Secret Wishes the User
 * added on a Friend's Wishlists, deleted ones included.
 */
export const makeWishlistExportQueries = Effect.gen(
  function* makeWishlistExportQueries() {
    const execute = yield* executor;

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
      Result: FriendRow,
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

    /** The User's live Wishlists, oldest first, each with its live Wishes. */
    const wishlistsOf = Effect.fn("DataExport.wishlistsOf")(
      function* wishlistsOf(ownerId: string) {
        const [lists, wishRows, circleRows, friendRows] = yield* Effect.all([
          wishlists(ownerId),
          wishes(ownerId),
          audienceCircles(ownerId),
          audienceFriends(ownerId),
        ]);

        const wishesOf = groupBy(wishRows, toWish);

        const circlesOf = groupBy(circleRows, ({ name }) => name);
        const friendsOf = groupBy(friendRows, toFriend);

        return lists.map((list): typeof ExportedWishlist.Type => ({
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

    return { secretWishesOf, wishlistsOf };
  }
);
