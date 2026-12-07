import { ALL_FLAGS_OFF } from "@zenvie/contracts/feature-flags/feature-flag";

import { callApiInProcess } from "#/lib/in-process-api.ts";

/**
 * Server only, in a server route's handler: the Feature flags, or every flag
 * off when they cannot be read, as the root route falls back (ADR 0008). Its
 * own file, which no page imports: it would bring the API into the client.
 */
export const readFeatureFlagsOnServer = async () =>
  await callApiInProcess((api) => api.featureFlags.list()).catch(
    () => ALL_FLAGS_OFF
  );
