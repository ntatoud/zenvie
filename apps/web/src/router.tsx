import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createRouter as createTanStackRouter } from "@tanstack/react-router";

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

  return createTanStackRouter({
    Wrap: ({ children }) => (
      <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
    ),
    context: { queryClient } satisfies RouterContext,
    defaultNotFoundComponent: NotFoundPage,
    defaultPreload: "intent",
    defaultPreloadStaleTime: 0,
    defaultViewTransition: viewTransition,
    routeTree,
    scrollRestoration: true,
  });
};

declare module "@tanstack/react-router" {
  interface Register {
    router: ReturnType<typeof getRouter>;
  }
}
