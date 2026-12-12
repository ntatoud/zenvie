import { Effect, Schema } from "effect";
import { SqlSchema } from "effect/sql";
import { sql } from "kysely";
import type { ExpressionBuilder, Kysely } from "kysely";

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

type Tables = typeof db extends Kysely<infer Schema> ? Schema : never;

const reservedBetween =
  ({ firstUserId, secondUserId }: typeof Pair.Type) =>
  (eb: ExpressionBuilder<Tables, "reservations">) =>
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
    ]);

const contributionsAcross = (contributorId: string, ownerId: string) =>
  reservationsOnWishlists()
    .innerJoin("contributions", "contributions.wishId", "reservations.wishId")
    .where("contributions.userId", "=", contributorId)
    .where("wishlists.ownerId", "=", ownerId);

/**
 * The queries of the Reservations and Contributions held between two Friends. A SqlError, or a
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

    // WARNING: wait for a Contribution under way to commit, so it is read and told before its Reservation goes.
    const lockBetween = SqlSchema.void({
      Request: Pair,
      execute: (pair) =>
        execute(
          db
            .selectFrom("reservations")
            .select("reservations.wishId")
            .where(reservedBetween(pair))
            .orderBy("reservations.wishId")
            .forUpdate()
        ),
    });

    const deleteBetween = SqlSchema.void({
      Request: Pair,
      execute: (pair) =>
        execute(
          db
            .deleteFrom("reservations")
            .where(reservedBetween(pair))
        ),
    });

    const countContributionsAcross = SqlSchema.findOne({
      Request: Schema.Struct({ ownerId: Schema.String, userId: Schema.String }),
      Result: Schema.Struct({ count: Schema.Int }),
      execute: ({ ownerId, userId }) =>
        execute(
          contributionsAcross(userId, ownerId).select(
            sql<number>`count(*)::int`.as("count")
          )
        ),
    });

    const deleteContributions = SqlSchema.void({
      Request: Pair,
      execute: ({ firstUserId, secondUserId }) =>
        execute(
          db
            .deleteFrom("contributions")
            .where((eb) =>
              eb.or([
                eb.and([
                  eb("userId", "=", firstUserId),
                  eb(
                    "wishId",
                    "in",
                    contributionsAcross(firstUserId, secondUserId).select(
                      "contributions.wishId"
                    )
                  ),
                ]),
                eb.and([
                  eb("userId", "=", secondUserId),
                  eb(
                    "wishId",
                    "in",
                    contributionsAcross(secondUserId, firstUserId).select(
                      "contributions.wishId"
                    )
                  ),
                ]),
              ])
            )
        ),
    });

    return {
      countContributions: (userId: string, ownerId: string) =>
        countContributionsAcross({ ownerId, userId }).pipe(
          Effect.map(({ count }) => count),
          Effect.orDie
        ),
      lockReservationsBetween: (pair: typeof Pair.Type) =>
        lockBetween(pair).pipe(Effect.orDie),
      deleteContributionsBetween: (pair: typeof Pair.Type) =>
        deleteContributions(pair).pipe(Effect.orDie),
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
