import { notFound } from "@tanstack/react-router";

import type { FeatureFlagStates } from "@zenvie/contracts/feature-flags/feature-flag";

type Flags = typeof FeatureFlagStates.Type;

/** The `beforeLoad` rule of `/welcome`: while the tour flag is off, the Tour does not exist (ADR 0008). */
export const assertTourOn = (flags: Flags) => {
  if (!flags.tour) {
    notFound({ throw: true });
  }
};
