import { NodeRuntime } from "@effect/platform-node";
import { Effect, Layer } from "effect";

import { Database } from "#/modules/database/index.ts";
import { FileStore } from "#/modules/files/index.ts";
import { copyProfilePictures } from "#/modules/profile-pictures/index.ts";

NodeRuntime.runMain(
  copyProfilePictures.pipe(
    Effect.provide(FileStore.r2.pipe(Layer.provideMerge(Database)))
  )
);
