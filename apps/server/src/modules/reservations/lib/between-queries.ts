import { Effect, Schema } from "effect";
import { SqlSchema } from "effect/sql";
import { sql } from "kysely";
import type { ExpressionBuilder, Kysely } from "kysely";

import { FriendRemoval } from "@zenvie/contracts/friends/friend";
import { executor } from "@zenvie/effect-kysely/kysely";

import { db } from "#/modules/database/index.ts";
import { reservationsOnWishlists } from "#/modules/reservations/lib/fragments.ts";

const count = sql<number>`count(*)::int`.as("count");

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
      Result: FriendRemoval,
      execute: ({ ownerId, userId }) =>
        execute(
          db.selectNoFrom([
            contributionsAcross(userId, ownerId)
              .select(count)
              .as("contributions"),
            reservationsAcross(userId, ownerId)
              .select(count)
              .as("reservations"),
          ])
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
        execute(db.deleteFrom("reservations").where(reservedBetween(pair))),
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
      countHeld: (userId: string, ownerId: string) =>
        countAcross({ ownerId, userId }).pipe(Effect.orDie),
      deleteContributionsBetween: (pair: typeof Pair.Type) =>
        deleteContributions(pair).pipe(Effect.orDie),
      deleteReservationsBetween: (pair: typeof Pair.Type) =>
        deleteBetween(pair).pipe(Effect.orDie),
      lockReservationsBetween: (pair: typeof Pair.Type) =>
        lockBetween(pair).pipe(Effect.orDie),
    };
  }
);
