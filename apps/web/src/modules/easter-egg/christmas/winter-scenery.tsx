import { lazy, Suspense } from "react";

import { useChristmasTheme } from "#/modules/easter-egg/christmas/use-christmas-theme.ts";

const Winter = lazy(
  async () => await import("#/modules/easter-egg/christmas/winter.tsx")
);

/**
 * The winter of a page a visitor stops on, in the Christmas theme: a light
 * snow that goes on, and, with `bank`, snow lying along the bottom of what it
 * fills. Without the theme, nothing, and none of its code is fetched.
 */
export const WinterScenery = ({ bank = false }: { readonly bank?: boolean }) =>
  useChristmasTheme() ? (
    <Suspense fallback={null}>
      <Winter bank={bank} />
    </Suspense>
  ) : null;
