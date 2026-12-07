import { QueryClient } from "@tanstack/react-query";
import { createRouter as createTanStackRouter } from "@tanstack/react-router";
import { setupRouterSsrQueryIntegration } from "@tanstack/react-router-ssr-query";

import { NotFoundPage } from "#/modules/app/not-found-page.tsx";
import { viewTransition } from "#/modules/app/view-transition.ts";
import { defineLinkLanguageStrategy } from "#/modules/preferences/link-language.ts";
import { routeTree } from "#/routeTree.gen.ts";

export interface RouterContext {
  readonly queryClient: QueryClient;
}

export const getRouter = () => {
  defineLinkLanguageStrategy();

  const queryClient = new QueryClient({
    defaultOptions: { queries: { staleTime: 30_000 } },
  });

  const router = createTanStackRouter({
    context: { queryClient } satisfies RouterContext,
    defaultNotFoundComponent: NotFoundPage,
    defaultPreload: "intent",
    defaultPreloadStaleTime: 0,
    defaultViewTransition: viewTransition,
    routeTree,
    scrollRestoration: true,
  });

  setupRouterSsrQueryIntegration({ queryClient, router });

  return router;
};

declare module "@tanstack/react-router" {
  interface Register {
    router: ReturnType<typeof getRouter>;
  }
}
