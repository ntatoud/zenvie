import { Effect, Schema } from "effect";
import { SqlSchema } from "effect/sql";

import { PROFILE_PICTURE_TYPE } from "@zenvie/contracts/profile-pictures/profile-picture";
import { executor } from "@zenvie/effect-kysely/kysely";

import { db } from "#/modules/database/index.ts";
import { FileStore } from "#/modules/files/index.ts";
import { profilePictureKey } from "#/modules/profile-pictures/lib/url.ts";

const StoredPicture = Schema.Struct({
  bytes: Schema.Uint8Array,
  pictureHash: Schema.String,
  userId: Schema.String,
});

/**
 * Copies every Profile picture `user_pictures` holds to the file store, at
 * the key its URL now names, and answers how many. A copy overwrites the
 * same bytes at the same key, so it can run again.
 */
export const copyProfilePictures = Effect.gen(function* copyProfilePictures() {
  const execute = yield* executor;
  const files = yield* FileStore;

  const pictures = yield* SqlSchema.findAll({
    Request: Schema.Void,
    Result: StoredPicture,
    execute: () =>
      execute(
        db
          .selectFrom("userPictures")
          .innerJoin("users", "users.id", "userPictures.userId")
          .select([
            "userPictures.userId",
            "userPictures.bytes",
            "users.pictureHash",
          ])
          .where("users.pictureHash", "is not", null)
          .orderBy("userPictures.userId")
      ),
  })(undefined);

  for (const { bytes, pictureHash, userId } of pictures) {
    yield* files.put(profilePictureKey(userId, pictureHash), {
      bytes,
      contentType: PROFILE_PICTURE_TYPE,
    });
  }

  yield* Effect.logInfo(`Copied ${pictures.length} Profile pictures`);

  return pictures.length;
});
