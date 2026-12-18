import { Effect, Schema } from "effect";
import { SqlSchema } from "effect/sql";
import { sql } from "kysely";

import { executor } from "@zenvie/effect-kysely/kysely";

import { db } from "#/modules/database/index.ts";
import { reservationsOnWishlists } from "#/modules/reservations/lib/fragments.ts";

const contributionsOnWishlists = () =>
  reservationsOnWishlists().innerJoin(
    "contributions",
    "contributions.wishId",
    "reservations.wishId"
  );

const EndedContribution = Schema.Struct({
  contributorId: Schema.String,
  ownerName: Schema.String,
  reserverName: Schema.String,
  wishId: Schema.String,
  wishTitle: Schema.String,
});

const endedContributions = () =>
  contributionsOnWishlists()
    .innerJoin("users as owners", "owners.id", "wishlists.ownerId")
    .innerJoin("users as reservers", "reservers.id", "reservations.userId")
    .select([
      "contributions.userId as contributorId",
      "owners.displayName as ownerName",
      "reservers.displayName as reserverName",
      "reservations.wishId",
      "wishes.title as wishTitle",
    ])
    .orderBy("reservations.wishId")
    .orderBy("contributions.userId");

const Pair = Schema.Struct({
  firstUserId: Schema.String,
  secondUserId: Schema.String,
});

const userIds = (rows: readonly { readonly userId: string }[]) =>
  rows.map(({ userId }) => userId);

/**
 * The queries that find who contributes to a Reservation on a Wish, a
 * Wishlist or any Wish of an Owner, and which Contributions end with the
 * Reservations of a User. A SqlError, or a row that does not decode, is a
 * defect.
 */
export const makeContributorQueries = Effect.gen(
  function* makeContributorQueries() {
    const execute = yield* executor;

    const contributorsOfWish = SqlSchema.findAll({
      Request: Schema.String,
      Result: Schema.Struct({ userId: Schema.String }),
      execute: (wishId) =>
        execute(
          db
            .selectFrom("contributions")
            .select("userId")
            .where("wishId", "=", wishId)
            .orderBy("userId")
        ),
    });

    const contributorsOfWishlist = SqlSchema.findAll({
      Request: Schema.String,
      Result: Schema.Struct({ userId: Schema.String }),
      execute: (wishlistId) =>
        execute(
          contributionsOnWishlists()
            .select("contributions.userId")
            .distinct()
            .where("wishlists.id", "=", wishlistId)
            .where("wishes.deletedAt", "is", null)
            .orderBy("contributions.userId")
        ),
    });

    const contributorsOfOwner = SqlSchema.findAll({
      Request: Schema.String,
      Result: Schema.Struct({ userId: Schema.String }),
      execute: (ownerId) =>
        execute(
          contributionsOnWishlists()
            .select("contributions.userId")
            .distinct()
            .where("wishlists.ownerId", "=", ownerId)
            .orderBy("contributions.userId")
        ),
    });

    // WARNING: lock before reading, so a Contribution under way commits first and is read and told before its Reservation goes.
    const lockReservation = SqlSchema.void({
      Request: Schema.String,
      execute: (wishId) =>
        execute(
          db
            .selectFrom("reservations")
            .select("wishId")
            .where("wishId", "=", wishId)
            .forUpdate()
        ),
    });

    const lockReservationsOfUser = SqlSchema.void({
      Request: Schema.String,
      execute: (userId) =>
        execute(
          reservationsOnWishlists()
            .select("reservations.wishId")
            .where((eb) =>
              eb.or([
                eb("reservations.userId", "=", userId),
                eb("wishlists.ownerId", "=", userId),
              ])
            )
            .orderBy("reservations.wishId")
            .modifyEnd(sql`for update of reservations`)
        ),
    });

    const endedWithWish = SqlSchema.findAll({
      Request: Schema.String,
      Result: EndedContribution,
      execute: (wishId) =>
        execute(endedContributions().where("reservations.wishId", "=", wishId)),
    });

    const endedWithReserver = SqlSchema.findAll({
      Request: Schema.String,
      Result: EndedContribution,
      execute: (reserverId) =>
        execute(
          endedContributions()
            .where("reservations.userId", "=", reserverId)
            .where("wishes.deletedAt", "is", null)
            .where("wishlists.deletedAt", "is", null)
        ),
    });

    const endedBetween = SqlSchema.findAll({
      Request: Pair,
      Result: EndedContribution,
      execute: ({ firstUserId, secondUserId }) =>
        execute(
          endedContributions()
            .where((eb) =>
              eb.or([
                eb.and([
                  eb("reservations.userId", "=", firstUserId),
                  eb("wishlists.ownerId", "=", secondUserId),
                ]),
                eb.and([
                  eb("reservations.userId", "=", secondUserId),
                  eb("wishlists.ownerId", "=", firstUserId),
                ]),
              ])
            )
            .where("wishes.deletedAt", "is", null)
            .where("wishlists.deletedAt", "is", null)
        ),
    });

    return {
      contributorsOfOwner: (ownerId: string) =>
        contributorsOfOwner(ownerId).pipe(Effect.map(userIds), Effect.orDie),
      contributorsOfWish: (wishId: string) =>
        contributorsOfWish(wishId).pipe(Effect.map(userIds), Effect.orDie),
      contributorsOfWishlist: (wishlistId: string) =>
        contributorsOfWishlist(wishlistId).pipe(
          Effect.map(userIds),
          Effect.orDie
        ),
      endedBetween: (pair: typeof Pair.Type) =>
        endedBetween(pair).pipe(Effect.orDie),
      endingWithUser: (userId: string) =>
        lockReservationsOfUser(userId).pipe(
          Effect.andThen(endedWithReserver(userId)),
          Effect.orDie
        ),
      endingWithWish: (wishId: string) =>
        lockReservation(wishId).pipe(
          Effect.andThen(endedWithWish(wishId)),
          Effect.orDie
        ),
    };
  }
);
