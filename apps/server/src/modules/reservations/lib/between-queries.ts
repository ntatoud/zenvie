import { Effect, Schema } from "effect";
import { SqlSchema } from "effect/sql";
import { sql } from "kysely";

import { executor } from "@zenvie/effect-kysely/kysely";

import { db } from "#/modules/database/index.ts";

const Pair = Schema.Struct({
  firstUserId: Schema.String,
  secondUserId: Schema.String,
});

/**
 * The Reservations `reserverId` holds on Wishes of `ownerId`'s Wishlists,
 * deleted and archived ones included.
 */
const reservationsAcross = (reserverId: string, ownerId: string) =>
  db
    .selectFrom("reservations")
    .innerJoin("wishes", "wishes.id", "reservations.wishId")
    .innerJoin("wishlists", "wishlists.id", "wishes.wishlistId")
    .where("reservations.userId", "=", reserverId)
    .where("wishlists.ownerId", "=", ownerId);

/**
 * The queries of the Reservations held between two Friends. A SqlError, or a
 * row that does not decode, is a defect.
 */
export const makeReservationsBetweenQueries = Effect.gen(
  function* makeReservationsBetweenQueries() {
    const execute = yield* executor;

    const countAcross = SqlSchema.findOne({
      Request: Schema.Struct({ ownerId: Schema.String, userId: Schema.String }),
      Result: Schema.Struct({ count: Schema.Int }),
      execute: ({ ownerId, userId }) =>
        execute(
          reservationsAcross(userId, ownerId).select(
            // `count` is a bigint, which drivers answer as a string.
            sql<number>`count(*)::int`.as("count")
          )
        ),
    });

    // Both ways: the Reservations of each on the other's Wishes.
    const deleteBetween = SqlSchema.void({
      Request: Pair,
      execute: ({ firstUserId, secondUserId }) =>
        execute(
          db
            .deleteFrom("reservations")
            .where((eb) =>
              eb.or([
                eb(
                  "wishId",
                  "in",
                  reservationsAcross(firstUserId, secondUserId).select(
                    "reservations.wishId"
                  )
                ),
                eb(
                  "wishId",
                  "in",
                  reservationsAcross(secondUserId, firstUserId).select(
                    "reservations.wishId"
                  )
                ),
              ])
            )
        ),
    });

    return {
      /** How many Reservations `userId` holds on Wishes of `ownerId`. */
      countReservations: (userId: string, ownerId: string) =>
        countAcross({ ownerId, userId }).pipe(
          Effect.map(({ count }) => count),
          Effect.orDie
        ),
      deleteReservationsBetween: (pair: typeof Pair.Type) =>
        deleteBetween(pair).pipe(Effect.orDie),
    };
  }
);
