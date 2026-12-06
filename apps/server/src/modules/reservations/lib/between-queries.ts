import { Effect, Schema } from "effect";
import { SqlSchema } from "effect/sql";
import { sql } from "kysely";

import { executor } from "@zenvie/effect-kysely/kysely";

import { db } from "#/modules/database/index.ts";
import { reservationsOnWishlists } from "#/modules/reservations/lib/fragments.ts";

const Pair = Schema.Struct({
  firstUserId: Schema.String,
  secondUserId: Schema.String,
});

const reservationsAcross = (reserverId: string, ownerId: string) =>
  reservationsOnWishlists()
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
            sql<number>`count(*)::int`.as("count")
          )
        ),
    });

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
