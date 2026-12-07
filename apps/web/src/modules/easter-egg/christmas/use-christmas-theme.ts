import { useRouteContext } from "@tanstack/react-router";

/** Whether the Christmas theme's Feature flag is on: off when the root's `beforeLoad` failed. */
export const useChristmasTheme = () =>
  useRouteContext({
    from: "__root__",
    select: (context) => context.featureFlags?.["christmas-theme"],
  });
