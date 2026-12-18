import { useFeatureFlag } from "#/modules/feature-flags/use-feature-flag.ts";

export const useChristmasTheme = () => useFeatureFlag("christmas-theme");
