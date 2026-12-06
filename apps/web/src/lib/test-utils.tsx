import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  Outlet,
  RouterProvider,
} from "@tanstack/react-router";
import type { ReactNode } from "react";
import { onTestFinished, vi } from "vite-plus/test";
import { render } from "vitest-browser-react";

import { getLocale, overwriteGetLocale } from "@zenvie/i18n/runtime";
import { Toaster } from "@zenvie/ui/toast";

/** What the API sends when it refuses or fails. */
export type ErrorBody =
  | { readonly _tag: string }
  | { readonly message: string };

/** What the API answers: a status, and a JSON body unless there is none. */
export interface Answer {
  readonly body?: unknown;
  readonly status: number;
  /** Held back until it settles, for a request still pending. */
  readonly after?: Promise<void>;
}

/** A request the page sent: its JSON body is left out when it had none. */
interface SentRequest {
  body?: unknown;
  // Set, with the body as a Blob, for a body that is neither JSON nor text.
  contentType?: string;
  readonly method: string;
  readonly path: string;
}

const respond = ({ body, status }: Answer) =>
  body === undefined
    ? new Response(null, { status })
    : Response.json(body, { status });

/**
 * Stubs `fetch` for the test: `route` answers each request, but a path that
 * `passThrough` accepts goes to the `fetch` stubbed before. Returns the
 * requests other than reads (GET), in the order they came.
 */
export const stubApi = (
  route: (request: SentRequest) => Answer | Promise<Answer>,
  {
    passThrough = () => false,
  }: { readonly passThrough?: (path: string) => boolean } = {}
) => {
  const sent: SentRequest[] = [];
  const before = globalThis.fetch;

  onTestFinished(() => {
    vi.unstubAllGlobals();
  });
  vi.stubGlobal(
    "fetch",
    vi.fn<typeof fetch>(async (input, init) => {
      await Promise.resolve();

      const incoming = new Request(input, init);
      const path = new URL(incoming.url).pathname;

      if (passThrough(path)) {
        return await before(input, init);
      }

      const request: SentRequest = { method: incoming.method, path };
      const contentType = incoming.headers.get("content-type");

      if (contentType !== null && !/json|text/u.test(contentType)) {
        request.body = await incoming.blob();
        request.contentType = contentType;
      } else {
        const text = await incoming.text();

        if (text !== "") {
          request.body = JSON.parse(text);
        }
      }

      if (request.method !== "GET") {
        sent.push(request);
      }

      const answer = await route(request);
      await answer.after;

      return respond(answer);
    })
  );

  return sent;
};

/**
 * Mounts `routes` (a component per path) under a memory router at `at`, with the
 * Toaster when `toasts`, and returns the router. No delay before a retry.
 */
export const renderRoutes = async (
  routes: Readonly<Record<string, () => ReactNode>>,
  {
    at = "/",
    toasts = false,
    client = new QueryClient({
      defaultOptions: { queries: { retryDelay: 0 } },
    }),
  }: {
    readonly at?: string;
    readonly client?: QueryClient;
    readonly toasts?: boolean;
  } = {}
) => {
  const root = createRootRoute({ component: Outlet });

  const router = createRouter({
    history: createMemoryHistory({ initialEntries: [at] }),
    routeTree: root.addChildren(
      Object.entries(routes).map(([path, component]) =>
        createRoute({ component, getParentRoute: () => root, path })
      )
    ),
  });

  await render(
    <QueryClientProvider client={client}>
      <RouterProvider router={router} />
      {toasts ? <Toaster /> : null}
    </QueryClientProvider>
  );

  return router;
};

export const calls = (sent: readonly SentRequest[]) =>
  sent.map(({ method, path }) => `${method} ${path}`);

export const bodies = (sent: readonly SentRequest[]) =>
  sent.map(({ body }) => body);

const englishLocale = getLocale;

export const inFrench = () => {
  overwriteGetLocale(() => "fr");
  onTestFinished(() => {
    overwriteGetLocale(englishLocale);
  });
};
