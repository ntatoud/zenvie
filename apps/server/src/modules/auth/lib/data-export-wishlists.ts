import { Effect, Schema, Struct } from "effect";
import { SqlSchema } from "effect/sql";

import {
  ExportedFriendName,
  ExportedWish,
} from "@zenvie/contracts/auth/data-export";
import type {
  ExportedAudience,
  ExportedCircle,
  ExportedWishlist,
} from "@zenvie/contracts/auth/data-export";
import { ArchiveReason } from "@zenvie/contracts/wishlists/archived-wish";
import { AudienceKind } from "@zenvie/contracts/wishlists/audience";
import { executor } from "@zenvie/effect-kysely/kysely";

import { db } from "#/modules/database/index.ts";
import { eventDateColumn } from "#/modules/wishlists/index.ts";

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

/** A name or a User, under the id of what holds it: a Wishlist, a Circle. */
const NamedRow = Schema.Struct({ groupId: Schema.String, name: Schema.String });

const FriendRow = Schema.Struct({
  ...ExportedFriendName.fields,
  groupId: Schema.String,
});

const CircleRow = Schema.Struct({ id: Schema.String, name: Schema.String });

/** What a Friend's row selects of them, ordered by `users.handle`. */
const friendColumns = ["users.handle", "users.displayName"] as const;

/** `rows` grouped by `groupId`, each group stripped to what `pick` keeps. */
const groupBy = <Row extends { readonly groupId: string }, Value>(
  rows: readonly Row[],
  pick: (row: Row) => Value
) => {
  const groups = new Map<string, Value[]>();

  for (const row of rows) {
    groups.set(row.groupId, [...(groups.get(row.groupId) ?? []), pick(row)]);
  }

  return (groupId: string): readonly Value[] => groups.get(groupId) ?? [];
};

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
 * The queries of the Wishlists and Circles part of a Data export: what the
 * User sees of their own things. A Wishlist or a Wish deleted, a Secret Wish
 * a Friend added and every Reservation stay out.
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
            .select(["wishlists.id as groupId", ...friendColumns])
            .orderBy("users.handle")
        ),
    });

    const circles = SqlSchema.findAll({
      Request: Schema.String,
      Result: CircleRow,
      execute: (ownerId) =>
        execute(
          db
            .selectFrom("circles")
            .select(["id", "name"])
            .where("ownerId", "=", ownerId)
            .orderBy("name")
            .orderBy("id")
        ),
    });

    const circleMembers = SqlSchema.findAll({
      Request: Schema.String,
      Result: FriendRow,
      execute: (ownerId) =>
        execute(
          db
            .selectFrom("circleMembers")
            .innerJoin("circles", "circles.id", "circleMembers.circleId")
            .innerJoin("users", "users.id", "circleMembers.friendId")
            .where("circles.ownerId", "=", ownerId)
            .select(["circles.id as groupId", ...friendColumns])
            .orderBy("users.handle")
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

    /** The User's Circles by name, each with its members by Handle. */
    const circlesOf = Effect.fn("DataExport.circlesOf")(function* circlesOf(
      ownerId: string
    ) {
      const [circleRows, memberRows] = yield* Effect.all([
        circles(ownerId),
        circleMembers(ownerId),
      ]);

      const membersOf = groupBy(memberRows, toFriend);

      return circleRows.map(({ id, name }): typeof ExportedCircle.Type => ({
        members: membersOf(id),
        name,
      }));
    });

    return { circlesOf, wishlistsOf };
  }
);
