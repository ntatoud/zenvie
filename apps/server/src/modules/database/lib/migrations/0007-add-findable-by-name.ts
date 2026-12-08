import { Effect } from "effect";

import { executor, postgres } from "@zenvie/effect-kysely/kysely";

const { schema } = postgres();

/**
 * `users.findable_by_name`: whether User search finds the User by the start
 * of their Handle or display name. On for every User, existing ones included;
 * off, only their exact Handle finds them.
 */
export const addFindableByName = Effect.gen(function* addFindableByName() {
  const execute = yield* executor;

  yield* execute(
    schema
      .alterTable("users")
      .addColumn("findable_by_name", "boolean", (column) =>
        column.notNull().defaultTo(true)
      )
  );
});
