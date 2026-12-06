import { Schema } from "effect";

/**
 * Every Feature flag, by name. Code reads a flag by one of these names; an
 * Admin turns it on or off at runtime (ADR 0008). Each has a kind, in
 * `FEATURE_FLAG_KINDS`.
 */
export const FEATURE_FLAGS = ["christmas-theme", "tour"] as const;

export const FeatureFlag = Schema.Literals(FEATURE_FLAGS);

/**
 * `release`: over a feature still being built; delete it, with every check of
 * it, once the feature is released to everyone (its leftover row is ignored).
 * `operational`: kept for good, switched by an Admin (a Christmas theme).
 */
export const FeatureFlagKind = Schema.Literals(["release", "operational"]);

export const FEATURE_FLAG_KINDS = {
  // The app dressed for Christmas: its colors, its icon and its title bar.
  "christmas-theme": "operational",
  // The Tour offered at `/welcome` right after Sign-up.
  tour: "release",
} as const satisfies Record<
  typeof FeatureFlag.Type,
  typeof FeatureFlagKind.Type
>;

export const featureFlagKind = (
  flag: typeof FeatureFlag.Type
): typeof FeatureFlagKind.Type => FEATURE_FLAG_KINDS[flag];

export const FeatureFlagStates = Schema.Record(FeatureFlag, Schema.Boolean);

/** Every Feature flag off: what a flag without a row is. */
export const ALL_FLAGS_OFF = Schema.decodeUnknownSync(FeatureFlagStates)(
  Object.fromEntries(FEATURE_FLAGS.map((flag) => [flag, false]))
);

export const SetFeatureFlag = Schema.Struct({ enabled: Schema.Boolean });

/**
 * Refused: the endpoint belongs to a feature whose Feature flag is off, so
 * the feature does not exist for now. Declared with status 404, as its page
 * answers.
 */
export const FeatureOff = Schema.TaggedStruct("FeatureOff", {});
