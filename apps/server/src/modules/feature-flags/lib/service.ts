import { Context, Effect, Layer, Schema } from "effect";
import { SqlSchema } from "effect/sql";

import {
  ALL_FLAGS_OFF,
  FEATURE_FLAGS,
  FeatureFlag,
  FeatureFlagStates,
  FeatureOff,
} from "@zenvie/contracts/feature-flags/feature-flag";
import { executor } from "@zenvie/effect-kysely/kysely";

import { db } from "#/modules/database/index.ts";

const Row = Schema.Struct({ enabled: Schema.Boolean, name: FeatureFlag });

/** The queries of the `featureFlags` table. */
const makeFlagQueries = Effect.gen(function* makeFlagQueries() {
  const execute = yield* executor;

  // Only the rows of flags the code still declares.
  const rows = SqlSchema.findAll({
    Request: Schema.Void,
    Result: Row,
    execute: () =>
      execute(
        db
          .selectFrom("featureFlags")
          .select(["name", "enabled"])
          .where("name", "in", FEATURE_FLAGS)
      ),
  });

  const upsert = SqlSchema.void({
    Request: Row,
    execute: ({ name, enabled }) =>
      execute(
        db
          .insertInto("featureFlags")
          .values({ enabled, name })
          .onConflict((conflict) =>
            conflict
              .column("name")
              .doUpdateSet({ enabled, updatedAt: new Date() })
          )
      ),
  });

  return { rows, upsert };
});

type FlagQueries = Effect.Success<typeof makeFlagQueries>;

const decodeStates = Schema.decodeUnknownEffect(FeatureFlagStates);

const allStates = ({ rows }: FlagQueries) =>
  rows(undefined).pipe(
    Effect.flatMap((found) =>
      decodeStates({
        ...ALL_FLAGS_OFF,
        ...Object.fromEntries(
          found.map(({ name, enabled }) => [name, enabled])
        ),
      })
    ),
    Effect.orDie,
    Effect.withSpan("FeatureFlags.all")
  );

const makeFeatureFlags = Effect.gen(function* makeFeatureFlags() {
  const queries = yield* makeFlagQueries;
  const all = allStates(queries);

  const isEnabled = (flag: typeof FeatureFlag.Type) =>
    all.pipe(Effect.map((states) => states[flag]));

  return {
    all,
    isEnabled,
    requireOn: (flag: typeof FeatureFlag.Type) =>
      isEnabled(flag).pipe(
        Effect.flatMap((on) =>
          on ? Effect.void : Effect.fail(FeatureOff.make({}))
        )
      ),
    set: (flag: typeof FeatureFlag.Type, enabled: boolean) =>
      queries.upsert({ enabled, name: flag }).pipe(
        Effect.orDie,
        Effect.andThen(all),
        Effect.withSpan("FeatureFlags.set", {
          attributes: { enabled, flag },
        })
      ),
  };
});

/**
 * The Feature flags, read from the database on every call, never cached: an
 * Admin's change reaches every server instance at its next request (ADR 0008).
 * A SqlError is a defect.
 */
export class FeatureFlags extends Context.Service<FeatureFlags>()(
  "@zenvie/server/feature-flags/FeatureFlags",
  {
    make: makeFeatureFlags,
  }
) {
  static readonly layer = Layer.effect(FeatureFlags, makeFeatureFlags);
}
