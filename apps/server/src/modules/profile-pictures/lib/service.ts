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
import {
  makePictureUrls,
  profilePictureKey,
} from "#/modules/profile-pictures/lib/url.ts";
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
  readonly urls: Effect.Success<typeof makePictureUrls>;
}

// WARNING: the delete holds the User's row and checks the hash again, so a set of the same picture under way never loses its object.
const deleteDropped = (
  { files, queries, sql }: Deps,
  userId: string,
  dropped: Option.Option<string>
) =>
  Option.isNone(dropped)
    ? Effect.void
    : Effect.gen(function* deleteIfStillDropped() {
        yield* queries.lockUser(userId);

        const current = yield* queries.hashOf(userId);

        if (Option.contains(current, dropped.value)) {
          return;
        }

        yield* files.remove(profilePictureKey(userId, dropped.value)).pipe(
          Effect.ignore({
            log: "Warn",
            message: "Profile picture not deleted",
          })
        );
      }).pipe(inTransaction(sql));

const swapHash = (
  { files, queries, sql }: Deps,
  userId: string,
  next: { readonly bytes: Uint8Array; readonly pictureHash: string } | null
) =>
  Effect.gen(function* lockedSwap() {
    yield* queries.lockUser(userId);

    const previous = yield* queries.hashOf(userId);

    if (next !== null) {
      yield* files
        .put(profilePictureKey(userId, next.pictureHash), {
          bytes: next.bytes,
          contentType: PROFILE_PICTURE_TYPE,
        })
        .pipe(Effect.orDie);
    }

    yield* queries.setHash(userId, next?.pictureHash ?? null);

    return previous;
  }).pipe(inTransaction(sql));

const set = Effect.fn("ProfilePictures.set")(function* set(
  deps: Deps,
  userId: string,
  bytes: Uint8Array
) {
  yield* check(bytes);

  const pictureHash = hashOf(bytes);
  const previous = yield* swapHash(deps, userId, { bytes, pictureHash });

  yield* deleteDropped(deps, userId, previous);

  return { pictureUrl: deps.urls.urlOf(userId, pictureHash) };
});

const makeProfilePictures = Effect.gen(function* makeProfilePictures() {
  const deps = {
    files: yield* FileStore,
    queries: yield* makePictureQueries,
    sql: yield* SqlClient.SqlClient,
    urls: yield* makePictureUrls,
  };

  return {
    deleteWithUser: <A, E, R>(
      userId: string,
      deleteUser: Effect.Effect<A, E, R>
    ) =>
      Effect.gen(function* deleteWithUser() {
        const previous = yield* deps.queries.hashOf(userId);
        const deleted = yield* deleteUser;

        yield* deleteDropped(deps, userId, previous);

        return deleted;
      }),
    remove: (userId: string) =>
      swapHash(deps, userId, null).pipe(
        Effect.flatMap((previous) => deleteDropped(deps, userId, previous)),
        Effect.withSpan("ProfilePictures.remove")
      ),
    set: (userId: string, bytes: Uint8Array) => set(deps, userId, bytes),
    urlOf: (userId: string) =>
      deps.queries
        .hashOf(userId)
        .pipe(Effect.map(Option.map((hash) => deps.urls.urlOf(userId, hash)))),
  };
});

/**
 * Profile pictures (ADR 0017). A set checks the WebP again, then stores it
 * and swaps the hash on `user` holding the User's row; the object a change
 * drops is deleted once it commits.
 */
export class ProfilePictures extends Context.Service<ProfilePictures>()(
  "@zenvie/server/profile-pictures/ProfilePictures",
  {
    make: makeProfilePictures,
  }
) {
  static readonly layer = Layer.effect(ProfilePictures, makeProfilePictures);
}
