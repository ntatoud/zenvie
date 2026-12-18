import { useRouteContext } from "@tanstack/react-router";

export const useContributionsOn = () =>
  useRouteContext({
    from: "__root__",
    select: (context) => context.featureFlags?.contributions,
  });
