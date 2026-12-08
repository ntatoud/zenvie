import { assert, describe, it } from "@effect/vitest";
import { Effect, Layer } from "effect";
import { SqlClient } from "effect/sql";
import { http, HttpResponse } from "msw";
import { setupServer } from "msw/node";
import sharp from "sharp";
import { afterAll, beforeAll } from "vite-plus/test";

import { FileStore, PictureCopier } from "#/modules/files/index.ts";
import { copyImageUrls, WishPictures } from "#/modules/wish-pictures/index.ts";
import { seed } from "#/seed.ts";
import { recordedFiles, TestDatabase } from "#/test/harness.ts";

const SHOP = "https://shop.example";

const CAMERA = `${SHOP}/camera.png`;

const MISSING = `${SHOP}/missing.png`;

const RACED = `${SHOP}/raced.png`;

const R2_DOWN = new Error("R2 is down");

const photo = await sharp({
  create: { background: "#cc6633", channels: 3, height: 300, width: 400 },
})
  .png()
  .toBuffer();

const image = () =>
  new HttpResponse(new Uint8Array(photo), {
    headers: { "content-type": "image/png" },
  });

const duringRacedFetch = { run: async () => {} };

const source = setupServer(
  http.get(CAMERA, image),
  http.get(MISSING, () => new HttpResponse(null, { status: 404 })),
  http.get(RACED, async () => {
    await duringRacedFetch.run();

    return image();
  })
);

const testLayer = (
  fileStore: Layer.Layer<FileStore, never, SqlClient.SqlClient>
) =>
  WishPictures.layer.pipe(
    Layer.provideMerge(fileStore),
    Layer.provideMerge(PictureCopier.within("2 seconds")),
    Layer.provideMerge(TestDatabase)
  );

const files = recordedFiles();

const brokenFiles = Layer.succeed(FileStore, {
  put: () => Effect.die(R2_DOWN),
  remove: () => Effect.void,
  urlOf: (key: string) => key,
});

const seededWithAddresses = Effect.gen(function* seededWithAddresses() {
  yield* seed;
  yield* imageAddressColumn;
});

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

const hashOf = (wishId: string) =>
  Effect.gen(function* readHash() {
    const sql = yield* SqlClient.SqlClient;

    const [row] = yield* sql<{ readonly hash: string | null }>`
      SELECT picture_hash AS hash FROM wishes WHERE id = ${wishId}`;

    return row?.hash ?? null;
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
        yield* seededWithAddresses;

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
      }).pipe(Effect.orDie, Effect.provide(testLayer(files.layer)))
  );

  it.effect("keeps a picture its Owner set during the run", () =>
    Effect.gen(function* keepsOwnersPicture() {
      yield* seededWithAddresses;

      const sql = yield* SqlClient.SqlClient;
      const services = yield* Effect.context<SqlClient.SqlClient>();
      const camera = yield* pointAt("Instant camera", RACED);

      duringRacedFetch.run = async () => {
        await Effect.runPromiseWith(services)(
          sql`UPDATE wishes SET picture_hash = 'set-by-owner' WHERE id = ${camera}`.pipe(
            Effect.orDie
          )
        );
      };

      const run = yield* copyImageUrls({ dryRun: false });

      assert.deepStrictEqual(run, {
        copied: [],
        failed: [{ address: RACED, reason: "WishPictured", wishId: camera }],
      });
      assert.strictEqual(yield* hashOf(camera), "set-by-owner");
    }).pipe(Effect.orDie, Effect.provide(testLayer(recordedFiles().layer)))
  );

  it.effect("reports a Wish whose store fails, and copies the next", () =>
    Effect.gen(function* reportsDefects() {
      yield* seededWithAddresses;

      const camera = yield* pointAt("Instant camera", CAMERA);
      const secret = yield* pointAt("Concert tickets", CAMERA);

      const run = yield* copyImageUrls({ dryRun: false });

      assert.deepStrictEqual(run, {
        copied: [],
        failed: [camera, secret].toSorted().map((wishId) => ({
          address: CAMERA,
          reason: String(R2_DOWN),
          wishId,
        })),
      });
    }).pipe(Effect.orDie, Effect.provide(testLayer(brokenFiles)))
  );

  it.effect(
    "fails, in a dry run too, a Secret Wish its Friend no longer sees",
    () =>
      Effect.gen(function* secretUnseen() {
        yield* seededWithAddresses;

        const sql = yield* SqlClient.SqlClient;
        const secret = yield* pointAt("Concert tickets", CAMERA);

        yield* sql`
          DELETE FROM friendships f USING wishes w, wishlists l
          WHERE w.id = ${secret} AND l.id = w.wishlist_id
            AND w.added_by_id IN (f.first_user_id, f.second_user_id)
            AND l.owner_id IN (f.first_user_id, f.second_user_id)`;

        const failed = [
          { address: CAMERA, reason: "WishNotFound", wishId: secret },
        ];

        assert.deepStrictEqual(yield* copyImageUrls({ dryRun: true }), {
          copied: [],
          failed,
        });
      }).pipe(Effect.orDie, Effect.provide(testLayer(recordedFiles().layer)))
  );
});
