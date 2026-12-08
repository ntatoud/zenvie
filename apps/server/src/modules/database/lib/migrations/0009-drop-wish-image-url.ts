import { Effect } from "effect";

import { executor, postgres } from "@zenvie/effect-kysely/kysely";

const { schema } = postgres();

/**
 * Drops the image addresses Wishes held before Wish pictures: a script copied
 * each into a Wish picture before this ran.
 */
export const dropWishImageUrl = Effect.gen(function* dropWishImageUrl() {
  const execute = yield* executor;

  yield* execute(schema.alterTable("wishes").dropColumn("image_url"));
});
