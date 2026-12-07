import { lazy, Suspense } from "react";

import { useChristmasTheme } from "#/modules/easter-egg/christmas/use-christmas-theme.ts";

const SnowfallCanvas = lazy(async () => {
  const { SnowfallCanvas: canvas } =
    await import("#/modules/easter-egg/christmas/snowfall.tsx");

  return { default: canvas };
});

/**
 * The snow `letItSnow` starts, in the Christmas theme: over the whole page,
 * so the root document renders it. Without the theme, nothing, and none of
 * its code is fetched.
 */
export const SnowfallLayer = () =>
  useChristmasTheme() ? (
    <Suspense fallback={null}>
      <SnowfallCanvas />
    </Suspense>
  ) : null;
