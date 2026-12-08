import { assert, describe, it } from "@effect/vitest";
import { Effect, Layer } from "effect";
import { SqlClient } from "effect/sql";
import { http, HttpResponse } from "msw";
import { setupServer } from "msw/node";
import sharp from "sharp";
import { afterAll, beforeAll } from "vite-plus/test";

import { PictureCopier } from "#/modules/files/index.ts";
import { copyImageUrls, WishPictures } from "#/modules/wish-pictures/index.ts";
import { seed } from "#/seed.ts";
import { recordedFiles, TestDatabase } from "#/test/harness.ts";

const SHOP = "https://shop.example";

const CAMERA = `${SHOP}/camera.png`;

const MISSING = `${SHOP}/missing.png`;

const photo = await sharp({
  create: { background: "#cc6633", channels: 3, height: 300, width: 400 },
})
  .png()
  .toBuffer();

const source = setupServer(
  http.get(
    CAMERA,
    () =>
      new HttpResponse(new Uint8Array(photo), {
        headers: { "content-type": "image/png" },
      })
  ),
  http.get(MISSING, () => new HttpResponse(null, { status: 404 }))
);

const files = recordedFiles();

const TestLayer = WishPictures.layer.pipe(
  Layer.provideMerge(files.layer),
  Layer.provideMerge(PictureCopier.within("2 seconds")),
  Layer.provideMerge(TestDatabase)
);

const imageAddressColumn = Effect.gen(function* imageAddressColumn() {
  const sql = yield* SqlClient.SqlClient;

  yield* sql`ALTER TABLE wishes ADD COLUMN IF NOT EXISTS image_url text`;
});

const pointAt = (title: string, address: string) =>
  Effect.gen(function* pointWishAt() {
    const sql = yield* SqlClient.SqlClient;

    const [wish] = yield* sql<{ readonly id: string }>`
      UPDATE wishes SET image_url = ${address}
      WHERE title = ${title} RETURNING id`;

    if (wish === undefined) {
      return yield* Effect.die(new Error(`No seeded Wish ${title}`));
    }

    return wish.id;
  });

const pictureKeysOf = (wishIds: readonly string[]) =>
  Effect.gen(function* readPictureKeys() {
    const sql = yield* SqlClient.SqlClient;

    const rows = yield* sql<{ readonly id: string; readonly hash: string }>`
      SELECT id, picture_hash AS hash FROM wishes
      WHERE id IN ${sql.in(wishIds)} AND picture_hash IS NOT NULL
      ORDER BY id`;

    return rows.map(({ hash, id }) => `wish/${id}/${hash}.webp`);
  });

const storedKeys = () => files.stored.map(({ key }) => key).toSorted();

describe("copying the Wishes' image addresses into Wish pictures", () => {
  beforeAll(() => {
    source.listen({ onUnhandledFrame: "error" });
  });

  afterAll(() => {
    source.close();
  });

  it.effect(
    "a dry run stores nothing, a run copies each address that answers, and a second run copies none again",
    () =>
      Effect.gen(function* copiesOnce() {
        yield* seed;
        yield* imageAddressColumn;

        const camera = yield* pointAt("Instant camera", CAMERA);
        const secret = yield* pointAt("Concert tickets", CAMERA);
        const scarf = yield* pointAt("Wool scarf", MISSING);

        yield* pointAt("A board game", "  ");

        const failure = {
          address: MISSING,
          reason: "answered 404",
          wishId: scarf,
        };

        const dryRun = yield* copyImageUrls({ dryRun: true });

        assert.deepStrictEqual(dryRun, {
          copied: [camera, secret].toSorted(),
          failed: [failure],
        });
        assert.deepStrictEqual(files.stored, []);

        const run = yield* copyImageUrls({ dryRun: false });

        assert.deepStrictEqual(run, dryRun);

        const keys = yield* pictureKeysOf([camera, secret, scarf]);

        assert.strictEqual(keys.length, 2);
        assert.deepStrictEqual(storedKeys(), keys.toSorted());

        const again = yield* copyImageUrls({ dryRun: false });

        assert.deepStrictEqual(again, { copied: [], failed: [failure] });
        assert.deepStrictEqual(storedKeys(), keys.toSorted());
      }).pipe(Effect.orDie, Effect.provide(TestLayer))
  );
});
