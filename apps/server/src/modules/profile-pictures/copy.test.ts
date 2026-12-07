import { createHash } from "node:crypto";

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

const PICTURE_HASH = createHash("sha256")
  .update(PROFILE_PICTURE)
  .digest("hex")
  .slice(0, 32);

describe("copying `user_pictures` to the file store", () => {
  it.effect(
    "puts each current picture at its key, skips one set since, and puts the same again on a second run",
    () =>
      Effect.gen(function* copiesTwice() {
        const key = yield* givePicture("admin@zenvie.dev", PICTURE_HASH);

        yield* givePicture("friend@zenvie.dev", "b".repeat(32));

        assert.strictEqual(yield* copyProfilePictures, 1);
        assert.deepStrictEqual(files.stored, [
          { bytes: PROFILE_PICTURE, contentType: "image/webp", key },
        ]);

        assert.strictEqual(yield* copyProfilePictures, 1);
        assert.deepStrictEqual(storedKeys(), [key, key]);
      }).pipe(
        Effect.provide(files.layer.pipe(Layer.provideMerge(SeededDatabase)))
      )
  );
});
