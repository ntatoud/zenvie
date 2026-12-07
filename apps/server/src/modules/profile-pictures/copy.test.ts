import { assert, describe, it } from "@effect/vitest";
import { Effect, Layer } from "effect";
import { SqlClient } from "effect/sql";

import { copyProfilePictures } from "#/modules/profile-pictures/index.ts";
import {
  PROFILE_PICTURE,
  recordedFiles,
  SeededDatabase,
} from "#/test/harness.ts";

const files = recordedFiles();

const givePicture = (email: string, pictureHash: string) =>
  Effect.gen(function* updateUserAndInsertPicture() {
    const sql = yield* SqlClient.SqlClient;

    const [user] = yield* sql<{ readonly id: string }>`
      UPDATE users SET picture_hash = ${pictureHash}
      WHERE email = ${email} RETURNING id`;

    if (user === undefined) {
      return yield* Effect.die(new Error(`No dev User ${email}`));
    }

    yield* sql`
      INSERT INTO user_pictures (user_id, bytes)
      VALUES (${user.id}, ${Buffer.from(PROFILE_PICTURE)})`;

    return `profile/${user.id}/${pictureHash}.webp`;
  }).pipe(Effect.orDie);

const storedKeys = () => files.stored.map(({ key }) => key);

describe("copying `user_pictures` to the file store", () => {
  it.effect(
    "puts each picture at its key, the same again on a second run",
    () =>
      Effect.gen(function* copiesTwice() {
        const keys = [
          yield* givePicture("admin@zenvie.dev", "a".repeat(32)),
          yield* givePicture("friend@zenvie.dev", "b".repeat(32)),
        ].toSorted();

        assert.strictEqual(yield* copyProfilePictures, 2);
        assert.deepStrictEqual(storedKeys().toSorted(), keys);
        assert.isTrue(
          files.stored.every(
            ({ bytes, contentType }) =>
              contentType === "image/webp" &&
              Buffer.from(bytes).equals(Buffer.from(PROFILE_PICTURE))
          )
        );

        assert.strictEqual(yield* copyProfilePictures, 2);
        assert.deepStrictEqual(
          storedKeys().toSorted(),
          [...keys, ...keys].toSorted()
        );
      }).pipe(
        Effect.provide(files.layer.pipe(Layer.provideMerge(SeededDatabase)))
      )
  );
});
