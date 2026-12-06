import { NodeRuntime } from "@effect/platform-node";
import { ConfigProvider, Effect, Layer, Redacted } from "effect";

import { PreviewBuildEnv } from "#/env.ts";
import { MigratedDatabase, replaceDataOnce } from "#/modules/database/index.ts";
import { seed } from "#/seed.ts";

const previewBranchUrl = PreviewBuildEnv.pipe(
  Effect.flatMap(({ context, databaseUrl }) =>
    context === "deploy-preview"
      ? Effect.succeed(databaseUrl)
      : Effect.die(
          new Error(
            `Refusing to reset the data: CONTEXT is ${context}, not deploy-preview`
          )
        )
  )
);

// Run by the Deploy Preview build (apps/web/netlify.toml): migrates the
// preview's database branch, then swaps its copy of production for the seed,
// the first time (ADR 0006).
const program = Effect.gen(function* resetPreview() {
  const url = yield* previewBranchUrl;

  const branch = MigratedDatabase.pipe(
    Layer.provide(
      ConfigProvider.layer(
        ConfigProvider.fromEnvRecord({ DATABASE_URL: Redacted.value(url) })
      )
    )
  );

  const ran = yield* replaceDataOnce(seed).pipe(Effect.provide(branch));

  yield* Effect.logInfo(
    ran ? "Preview database seeded" : "Preview database already seeded"
  );
});

NodeRuntime.runMain(program);
