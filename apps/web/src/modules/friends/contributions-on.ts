import { useRouteContext } from "@tanstack/react-router";

/** Whether the `contributions` Feature flag is on, from the router context. */
export const useContributionsOn = () =>
  useRouteContext({
    from: "__root__",
    select: (context) => context.featureFlags?.contributions === true,
  });
