import { Effect } from "effect";
import { sql } from "kysely";

import { executor, postgres } from "@zenvie/effect-kysely/kysely";

const { schema } = postgres();

/**
 * `reservations.open_to_sharing`: whether other Friends may add a
 * Contribution to it; off for every Reservation, existing ones included.
 * One row per Contribution: at most one per User and Reservation, deleted
 * with its Reservation or its User. `amount` is in minor units of the
 * Wishlist's currency.
 */
export const createContributions = Effect.gen(function* createContributions() {
  const execute = yield* executor;

  yield* execute(
    schema
      .alterTable("reservations")
      .addColumn("open_to_sharing", "boolean", (column) =>
        column.notNull().defaultTo(false)
      )
  );

  yield* execute(
    schema
      .createTable("contributions")
      .addColumn("wish_id", "uuid", (column) =>
        column
          .notNull()
          .references("reservations.wish_id")
          .onDelete("cascade")
      )
      .addColumn("user_id", "uuid", (column) =>
        column.notNull().references("users.id").onDelete("cascade")
      )
      .addColumn("amount", "integer")
      .addColumn("comment", "text")
      .addColumn("created_at", "timestamptz", (column) =>
        column.notNull().defaultTo(sql`now()`)
      )
      .addColumn("updated_at", "timestamptz", (column) =>
        column.notNull().defaultTo(sql`now()`)
      )
      .addPrimaryKeyConstraint("contributions_pkey", ["wish_id", "user_id"])
      .addCheckConstraint("contributions_amount", sql`amount >= 0`)
  );

  yield* execute(
    schema
      .createIndex("contributions_user_idx")
      .on("contributions")
      .columns(["user_id"])
  );
});
