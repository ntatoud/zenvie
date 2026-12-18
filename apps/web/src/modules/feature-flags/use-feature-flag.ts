import { useRouteContext } from "@tanstack/react-router";

import type { FeatureFlag } from "@zenvie/contracts/feature-flags/feature-flag";

/** Whether `flag` is on: off (undefined) when the root's `beforeLoad` failed. */
export const useFeatureFlag = (flag: typeof FeatureFlag.Type) =>
  useRouteContext({
    from: "__root__",
    select: (context) => context.featureFlags?.[flag],
  });
