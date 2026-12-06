import { NodeRuntime } from "@effect/platform-node";
import { Effect, Layer } from "effect";

import { MigratedDatabase } from "#/modules/database/lib/client.ts";

NodeRuntime.runMain(
  Layer.build(MigratedDatabase).pipe(
    Effect.scoped,
    Effect.andThen(Effect.logInfo("Database migrated"))
  )
);
