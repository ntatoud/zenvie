import { Effect } from "effect";

import { executor, postgres } from "@zenvie/effect-kysely/kysely";

const { schema } = postgres();

/**
 * `wishes.picture_hash`: the hash of the Wish picture's bytes, which its key
 * and URL carry (ADR 0017). Null while the Wish has none.
 */
export const addWishPictureHash = Effect.gen(function* addWishPictureHash() {
  const execute = yield* executor;

  yield* execute(schema.alterTable("wishes").addColumn("picture_hash", "text"));
});
