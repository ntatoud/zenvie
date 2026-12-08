import { NodeRuntime } from "@effect/platform-node";
import { Effect, Layer } from "effect";

import { Database } from "#/modules/database/index.ts";
import {
  FileStore,
  PictureCopier,
  PlaceholderFiles,
} from "#/modules/files/index.ts";
import { copyImageUrls, WishPictures } from "#/modules/wish-pictures/index.ts";

const dryRun = process.argv.includes("--dry-run");

const report = Effect.fn("reportImageUrls")(function* reportImageUrls({
  copied,
  failed,
}: Effect.Success<ReturnType<typeof copyImageUrls>>) {
  for (const { address, reason, wishId } of failed) {
    yield* Effect.logWarning(`Wish ${wishId}: ${reason} (${address})`);
  }

  yield* Effect.logInfo(
    `${dryRun ? "Would copy" : "Copied"} ${copied.length} image addresses into Wish pictures, ${failed.length} failed`
  );
});

NodeRuntime.runMain(
  copyImageUrls({ dryRun }).pipe(
    Effect.flatMap(report),
    Effect.provide(
      WishPictures.layer.pipe(
        Layer.provideMerge([
          dryRun ? PlaceholderFiles : FileStore.r2,
          PictureCopier.layer,
        ]),
        Layer.provideMerge(Database)
      )
    )
  )
);
