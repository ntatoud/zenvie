import { queryOptions } from "@tanstack/react-query";
import { createServerFn } from "@tanstack/react-start";

import type { FeatureFlagStates } from "@zenvie/contracts/feature-flags/feature-flag";

import { callApiInProcess } from "#/lib/in-process-api.ts";

/** Whether each Feature flag is on, read through the API on the server. */
const getFeatureFlags = createServerFn({ method: "GET" }).handler(
  async (): Promise<typeof FeatureFlagStates.Type> =>
    await callApiInProcess((api) => api.featureFlags.list())
);

/**
 * The Feature flags, a minute fresh in the browser. The root route reads them
 * into the router context without holding a navigation back (ADR 0008). Kept
 * for good, as the current User: once dropped, the next navigation turns every
 * flag off until a read lands.
 */
export const featureFlagsQueryOptions = queryOptions({
  gcTime: Number.POSITIVE_INFINITY,
  queryFn: async () => await getFeatureFlags(),
  queryKey: ["featureFlags"],
  staleTime: 60_000,
});
