import { Effect } from "effect";

import { executor, postgres } from "@zenvie/effect-kysely/kysely";

const { schema } = postgres();

/**
 * Drops the Profile pictures' bytes from Postgres: the file store holds them
 * since they were copied there (ADR 0017).
 */
export const dropUserPictures = Effect.gen(function* dropUserPictures() {
  const execute = yield* executor;

  yield* execute(schema.dropTable("user_pictures"));
});
