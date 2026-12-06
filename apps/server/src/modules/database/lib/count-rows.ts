import { Effect, Schema } from "effect";
import { sql } from "kysely";
import type { Compilable } from "kysely";

import { executor } from "@zenvie/effect-kysely/kysely";

export const countColumn = sql<number>`count(*)::int`.as("count");

const decodeCount = Schema.decodeUnknownEffect(
  Schema.Struct({ count: Schema.Int })
);

/**
 * Makes `countRows`: runs a query that selects `countColumn` and answers the
 * count. A SqlError, or a row that does not decode, is a defect.
 */
export const makeCountRows = Effect.gen(function* makeCountRows() {
  const execute = yield* executor;

  return (query: Compilable<{ readonly count: number }>) =>
    execute(query).pipe(
      Effect.flatMap(([row]) => decodeCount(row)),
      Effect.map(({ count }) => count),
      Effect.orDie
    );
});
