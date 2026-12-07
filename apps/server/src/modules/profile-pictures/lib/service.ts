import { createHash } from "node:crypto";

import { Context, Effect, Layer, Option } from "effect";
import { SqlClient } from "effect/sql";

import {
  PictureNotWebp,
  PictureTooLarge,
  PictureWrongSize,
  PROFILE_PICTURE_MAX_BYTES,
  PROFILE_PICTURE_SIZE,
  PROFILE_PICTURE_TYPE,
} from "@zenvie/contracts/profile-pictures/profile-picture";

import { inTransaction } from "#/modules/database/index.ts";
import { FileStore } from "#/modules/files/index.ts";
import { makePictureQueries } from "#/modules/profile-pictures/lib/queries.ts";
import { profilePictureKey } from "#/modules/profile-pictures/lib/url.ts";
import { webpSize } from "#/modules/profile-pictures/lib/webp.ts";

type Queries = Effect.Success<typeof makePictureQueries>;

const HASH_LENGTH = 32;

const hashOf = (bytes: Uint8Array) =>
  createHash("sha256").update(bytes).digest("hex").slice(0, HASH_LENGTH);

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

interface Deps {
  readonly files: FileStore["Service"];
  readonly queries: Queries;
  readonly sql: SqlClient.SqlClient;
}

const deleteObject = (
  { files }: Deps,
  userId: string,
  previous: Option.Option<string>,
  kept: string | null = null
) =>
  Option.isSome(previous) && previous.value !== kept
    ? files
        .remove(profilePictureKey(userId, previous.value))
        .pipe(
          Effect.ignore({ log: "Warn", message: "Profile picture not deleted" })
        )
    : Effect.void;

const replaceHash = (
  { queries, sql }: Deps,
  userId: string,
  pictureHash: string | null
) =>
  queries.hashOf(userId).pipe(
    Effect.tap(() => queries.setHash(userId, pictureHash)),
    inTransaction(sql)
  );

const set = Effect.fn("ProfilePictures.set")(function* set(
  deps: Deps,
  userId: string,
  bytes: Uint8Array
) {
  yield* check(bytes);

  const pictureHash = hashOf(bytes);
  const key = profilePictureKey(userId, pictureHash);

  yield* deps.files
    .put(key, { bytes, contentType: PROFILE_PICTURE_TYPE })
    .pipe(Effect.orDie);

  const previous = yield* replaceHash(deps, userId, pictureHash);

  yield* deleteObject(deps, userId, previous, pictureHash);

  return { pictureUrl: deps.files.urlOf(key) };
});

const makeProfilePictures = Effect.gen(function* makeProfilePictures() {
  const deps = {
    files: yield* FileStore,
    queries: yield* makePictureQueries,
    sql: yield* SqlClient.SqlClient,
  };

  return {
    deleteWithUser: <A, E, R>(
      userId: string,
      deleteUser: Effect.Effect<A, E, R>
    ) =>
      Effect.gen(function* deleteWithUser() {
        const previous = yield* deps.queries.hashOf(userId);
        const deleted = yield* deleteUser;

        yield* deleteObject(deps, userId, previous);

        return deleted;
      }),
    remove: (userId: string) =>
      replaceHash(deps, userId, null).pipe(
        Effect.flatMap((previous) => deleteObject(deps, userId, previous)),
        Effect.withSpan("ProfilePictures.remove")
      ),
    set: (userId: string, bytes: Uint8Array) => set(deps, userId, bytes),
    urlOf: (userId: string) =>
      deps.queries
        .hashOf(userId)
        .pipe(
          Effect.map(
            Option.map((hash) =>
              deps.files.urlOf(profilePictureKey(userId, hash))
            )
          )
        ),
  };
});

/**
 * Profile pictures (ADR 0017). A User sets or removes their own; on a set,
 * the server checks the WebP again, never trusting the browser's resize,
 * stores it under a key carrying its hash, then keeps the hash on `user`. The
 * object a change drops is deleted once the change commits.
 */
export class ProfilePictures extends Context.Service<ProfilePictures>()(
  "@zenvie/server/profile-pictures/ProfilePictures",
  {
    make: makeProfilePictures,
  }
) {
  static readonly layer = Layer.effect(ProfilePictures, makeProfilePictures);
}
