import { Layer } from "effect";

import { FeatureFlagsHandlers } from "#/modules/feature-flags/lib/handlers.ts";
import { FeatureFlags } from "#/modules/feature-flags/lib/service.ts";

export const FeatureFlagsModule = FeatureFlagsHandlers.pipe(
  Layer.provide(FeatureFlags.layer)
);

export { FeatureFlags } from "#/modules/feature-flags/lib/service.ts";

export { seedReleaseFlags } from "#/modules/feature-flags/lib/seed.ts";
