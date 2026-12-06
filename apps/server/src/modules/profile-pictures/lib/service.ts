import { createHash } from "node:crypto";

import { Context, Effect, Layer, Option } from "effect";
import { SqlClient } from "effect/sql";

import {
  PictureNotFound,
  PictureNotWebp,
  PictureTooLarge,
  PictureWrongSize,
  PROFILE_PICTURE_MAX_BYTES,
  PROFILE_PICTURE_SIZE,
} from "@zenvie/contracts/profile-pictures/profile-picture";

import { inTransaction } from "#/modules/database/index.ts";
import { makePictureQueries } from "#/modules/profile-pictures/lib/queries.ts";
import { webpSize } from "#/modules/profile-pictures/lib/webp.ts";

type Queries = Effect.Success<typeof makePictureQueries>;

// 128 bits of SHA-256: the URL changes exactly when the bytes do.
const HASH_LENGTH = 32;

const hashOf = (bytes: Uint8Array) =>
  createHash("sha256").update(bytes).digest("hex").slice(0, HASH_LENGTH);

/** Refuses what is not a 256×256 WebP of at most 200 KB (ADR 0012). */
const check = (bytes: Uint8Array) => {
  if (bytes.length > PROFILE_PICTURE_MAX_BYTES) {
    return Effect.fail(PictureTooLarge.make({}));
  }

  const size = webpSize(bytes);

  if (Option.isNone(size)) {
    return Effect.fail(PictureNotWebp.make({}));
  }

  return size.value.width === PROFILE_PICTURE_SIZE &&
    size.value.height === PROFILE_PICTURE_SIZE
    ? Effect.void
    : Effect.fail(PictureWrongSize.make({}));
};

const set = Effect.fn("ProfilePictures.set")(function* set(
  queries: Queries,
  sql: SqlClient.SqlClient,
  userId: string,
  bytes: Uint8Array
) {
  yield* check(bytes);

  const pictureHash = hashOf(bytes);

  yield* queries
    .setPicture({ bytes, pictureHash, userId })
    .pipe(inTransaction(sql));

  return { pictureHash };
});

const makeProfilePictures = Effect.gen(function* makeProfilePictures() {
  const queries = yield* makePictureQueries;
  const sql = yield* SqlClient.SqlClient;

  return {
    bytesOf: (userId: string, hash: string) =>
      queries.bytesOf(userId, hash).pipe(
        Effect.flatMap(Effect.fromOption(() => PictureNotFound.make({}))),
        Effect.map(({ bytes }) => bytes),
        Effect.withSpan("ProfilePictures.bytesOf")
      ),
    remove: (userId: string) =>
      queries
        .removePicture(userId)
        .pipe(inTransaction(sql), Effect.withSpan("ProfilePictures.remove")),
    set: (userId: string, bytes: Uint8Array) =>
      set(queries, sql, userId, bytes),
  };
});

/**
 * Profile pictures (ADR 0012). A User sets or removes their own; on a set, the server checks the
 * WebP again, never trusting the browser's resize, then keeps its bytes and
 * their hash in one transaction. Anyone reads a picture by its User and its
 * hash: a stale hash is not found, so an answer never changes for its URL.
 */
export class ProfilePictures extends Context.Service<ProfilePictures>()(
  "@zenvie/server/profile-pictures/ProfilePictures",
  {
    make: makeProfilePictures,
  }
) {
  static readonly layer = Layer.effect(ProfilePictures, makeProfilePictures);
}
