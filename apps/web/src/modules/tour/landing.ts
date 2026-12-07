import type { FeatureFlagStates } from "@zenvie/contracts/feature-flags/feature-flag";

type Flags = typeof FeatureFlagStates.Type;

/**
 * Where a Sign-up lands: the Tour, which then goes on to `redirect`, while the
 * tour flag is on; `redirect` itself otherwise.
 */
export const landingAfterSignUp = (redirect: string, flags: Flags) => {
  if (!flags.tour) {
    return redirect;
  }

  return redirect === "/"
    ? "/welcome"
    : `/welcome?${new URLSearchParams({ redirect })}`;
};
