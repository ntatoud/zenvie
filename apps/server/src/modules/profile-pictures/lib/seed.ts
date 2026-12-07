import { Effect } from "effect";

import { STATIC_PICTURES } from "#/modules/files/index.ts";
import { makePictureQueries } from "#/modules/profile-pictures/lib/queries.ts";

const SEED_HASHES = STATIC_PICTURES.map((name) => name.replace(/\.webp$/u, ""));

/**
 * Gives `userIds` the seed's Profile pictures in turn. Their bytes are static
 * files of the app, which the placeholder file store points at, so a Deploy
 * Preview shows them: the seed stores nothing.
 */
export const seedProfilePictures = (userIds: readonly string[]) =>
  Effect.gen(function* seedPictures() {
    const queries = yield* makePictureQueries;

    for (const [index, userId] of userIds.entries()) {
      yield* queries.setHash(
        userId,
        SEED_HASHES[index % SEED_HASHES.length] ?? null
      );
    }
  });
