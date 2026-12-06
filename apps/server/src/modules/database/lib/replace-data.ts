import { Effect } from "effect";
import { SqlClient } from "effect/sql";
import { sql } from "kysely";

import { executor, postgres } from "@zenvie/effect-kysely/kysely";

import { db } from "#/modules/database/lib/db.ts";

const untyped = postgres<{
  data_replacement: { emptied_at: Date; filled_at: Date | null };
}>();

/**
 * Runs once per Deploy Preview branch (ADR 0006), so testers' data survives
 * the next build; a failed `fill` runs again. `fill` runs outside any
 * transaction: yielded refuses to register a User inside one it does not own.
 */
export const replaceDataOnce = <R>(fill: Effect.Effect<void, never, R>) =>
  Effect.gen(function* replacesData() {
    const execute = yield* executor;
    const sqlClient = yield* SqlClient.SqlClient;

    const empty = Effect.gen(function* emptiesOnce() {
      yield* execute(
        db.selectNoFrom(
          sql`pg_advisory_xact_lock(hashtext('data_replacement'))`.as("locked")
        )
      );
      yield* execute(
        untyped.schema
          .createTable("data_replacement")
          .ifNotExists()
          .addColumn("emptied_at", "timestamptz", (column) =>
            column.notNull().defaultTo(sql`now()`)
          )
          .addColumn("filled_at", "timestamptz")
      );

      const filled = yield* execute(
        untyped
          .selectFrom("data_replacement")
          .select("filled_at")
          .where("filled_at", "is not", null)
      );

      if (filled.length > 0) {
        return false;
      }

      yield* sqlClient`TRUNCATE users, auth_pending, auth_proofs, feature_flags, data_replacement CASCADE`;
      yield* execute(untyped.insertInto("data_replacement").defaultValues());

      return true;
    });

    if (!(yield* sqlClient.withTransaction(empty))) {
      return false;
    }

    yield* fill;
    yield* execute(
      untyped.updateTable("data_replacement").set({ filled_at: sql`now()` })
    );

    return true;
  }).pipe(Effect.orDie);
