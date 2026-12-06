import { Effect, Schema } from "effect";
import { SqlSchema } from "effect/sql";
import { sql } from "kysely";
import type { SelectQueryBuilder } from "kysely";

import { executor } from "@zenvie/effect-kysely/kysely";

import type { DB } from "#/modules/database/lib/db.gen.ts";

const Count = Schema.Struct({ count: Schema.Int });

/**
 * Makes `countOf`: how many rows `rowsOf` selects for an Owner, for a limit
 * per User. A SqlError is a defect.
 */
export const makeCountOf = <TB extends keyof DB>(
  rowsOf: (ownerId: string) => SelectQueryBuilder<DB, TB, object>
) =>
  Effect.gen(function* countRows() {
    const execute = yield* executor;

    const countOf = SqlSchema.findOne({
      Request: Schema.String,
      Result: Count,
      execute: (ownerId) =>
        execute(rowsOf(ownerId).select(sql<number>`count(*)::int`.as("count"))),
    });

    return (ownerId: string) =>
      countOf(ownerId).pipe(
        Effect.map(({ count }) => count),
        Effect.orDie
      );
  });
