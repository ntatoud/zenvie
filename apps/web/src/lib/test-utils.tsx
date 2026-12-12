import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  Outlet,
  RouterProvider,
} from "@tanstack/react-router";
import { Deferred, Effect } from "effect";
import { http, passthrough } from "msw";
import type { ReactNode } from "react";
import { expect, onTestFinished } from "vite-plus/test";
import { page } from "vite-plus/test/browser";
import type { Locator } from "vite-plus/test/browser";
import { cleanup, render } from "vitest-browser-react";

import { getLocale, overwriteGetLocale } from "@zenvie/i18n/runtime";
import { elementOf } from "@zenvie/ui/testing/dom";
import { Toaster, toast } from "@zenvie/ui/toast";

import { worker } from "#/lib/test-worker.ts";

/** What the API sends when it refuses or fails. */
export type ErrorBody =
  | { readonly _tag: string }
  | { readonly message: string };

/**
 * What the API answers: a status, and a JSON body unless there is none; or
 * nothing at all, `unreachable`, as with no network.
 */
export type Answer = {
  /** Held back until it settles, for a request still pending. */
  readonly after?: Promise<void>;
} & (
  | { readonly body?: unknown; readonly status: number }
  | { readonly unreachable: true }
);

/** The answer of an API out of reach: the request fails before any response. */
export const unreachable: Answer = { unreachable: true };

/** A request the page sent: its JSON body, and its query, are left out when it had none. */
export interface SentRequest {
  body?: unknown;
  contentType?: string;
  readonly method: string;
  readonly path: string;
  query?: Readonly<Record<string, string>>;
}

const respond = (answer: Answer) => {
  if ("unreachable" in answer) {
    return Response.error();
  }

  return answer.body === undefined
    ? new Response(null, { status: answer.status })
    : Response.json(answer.body, { status: answer.status });
};

interface Waiter {
  readonly arrived: Deferred.Deferred<undefined>;
  readonly count: number;
}

const waiters = new WeakMap<readonly SentRequest[], Waiter[]>();

/**
 * The requests of `sent` once `count` are in: the page may show an outcome
 * before the request that caused it reached the stub.
 */
export const requestsSent = async (
  sent: readonly SentRequest[],
  count: number
) => {
  if (sent.length < count) {
    const arrived = Effect.runSync(Deferred.make<undefined>());

    waiters.set(sent, [...(waiters.get(sent) ?? []), { arrived, count }]);
    await Effect.runPromise(Deferred.await(arrived));
  }

  return sent;
};

const releaseWaiters = (sent: readonly SentRequest[]) => {
  const all = waiters.get(sent) ?? [];

  waiters.set(
    sent,
    all.filter(({ count }) => sent.length < count)
  );

  for (const { arrived } of all.filter(({ count }) => sent.length >= count)) {
    Effect.runSync(Deferred.succeed(arrived, undefined));
  }
};

/**
 * A gate for a stub to await before it answers: `answer` opens it, and so
 * does the end of the test, so no request outlives it.
 */
export const holdAnswers = () => {
  const gate = Effect.runSync(Deferred.make<undefined>());

  const answer = () => {
    Effect.runSync(Deferred.succeed(gate, undefined));
  };

  onTestFinished(answer);

  return { answer, held: Effect.runPromise(Deferred.await(gate)) };
};

/** A one-pixel PNG, as the image at `url`: a page's image no real server hosts. */
export const serveImage = (url: string) => {
  const png = Uint8Array.from(
    atob(
      "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII="
    ),
    (char) => char.codePointAt(0) ?? 0
  );

  worker.use(
    http.get(
      url,
      () => new Response(png, { headers: { "content-type": "image/png" } })
    )
  );
};

/**
 * Answers the API for the test through MSW: `route` answers each request, but a
 * path that `passThrough` accepts goes to the network. Returns the requests
 * other than reads (GET), in the order they came; `reads` also gets the GETs.
 */
export const stubApi = (
  route: (request: SentRequest) => Answer | Promise<Answer>,
  {
    passThrough = () => false,
    reads,
  }: {
    readonly passThrough?: (path: string) => boolean;
    readonly reads?: SentRequest[];
  } = {}
) => {
  const sent: SentRequest[] = [];

  worker.use(
    http.all("*/api/*", async ({ request: incoming }) => {
      const url = new URL(incoming.url);
      const path = url.pathname;

      if (passThrough(path)) {
        return passthrough();
      }

      const request: SentRequest = { method: incoming.method, path };

      if (url.search !== "") {
        request.query = Object.fromEntries(url.searchParams);
      }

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

      if (request.method === "GET") {
        reads?.push(request);
      } else {
        sent.push(request);
        releaseWaiters(sent);
      }

      const answer = await route(request);
      await answer.after;

      return respond(answer);
    })
  );
  onTestFinished(() => {
    worker.resetHandlers();
  });

  return sent;
};

const TOAST_EXIT_WAIT_MS = 5000;

/**
 * Mounts `routes` (a component per path) under a memory router at `at`, with the
 * Toaster when `toasts` and `featureFlags` in the root context, and returns the
 * router. No delay before a retry.
 */
export const renderRoutes = async (
  routes: Readonly<Record<string, () => ReactNode>>,
  {
    at = "/",
    featureFlags = {},
    toasts = false,
    client = new QueryClient({
      defaultOptions: { queries: { retryDelay: 0 } },
    }),
  }: {
    readonly at?: string;
    readonly client?: QueryClient;
    readonly featureFlags?: Readonly<Record<string, boolean>>;
    readonly toasts?: boolean;
  } = {}
) => {
  const root = createRootRoute({
    beforeLoad: () => ({ featureFlags }),
    component: Outlet,
  });

  const router = createRouter({
    history: createMemoryHistory({ initialEntries: [at] }),
    routeTree: root.addChildren(
      Object.entries(routes).map(([path, component]) =>
        createRoute({ component, getParentRoute: () => root, path })
      )
    ),
  });

  // WARNING: every test shares one store of toasts; one left over covers the next page and takes its clicks.
  onTestFinished(async () => {
    toast.dismiss();
    await expect
      .poll(() => document.querySelector("[data-slot=toast]"), {
        timeout: TOAST_EXIT_WAIT_MS,
      })
      .toBeNull();
  });

  // WARNING: a collection outlives its page and keeps reading; unstopped, its reads land in the next test's API stub.
  onTestFinished(async () => {
    await cleanup();
    await client.cancelQueries();
    client.clear();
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

export const photo = async (
  width: number,
  height: number,
  type = "image/png"
) => {
  const canvas = new OffscreenCanvas(width, height);
  const context = canvas.getContext("2d");

  if (context === null) {
    throw new Error("No 2D context");
  }

  context.fillStyle = "#7c3aed";
  context.fillRect(0, 0, width, height);

  const blob = await canvas.convertToBlob({ type });

  return new File([blob], "photo", { type });
};

/** The input a file upload trigger opens: hidden from roles and labels, so `upload` needs it found from its trigger. */
export const fileInputOf = (trigger: Locator) =>
  page.elementLocator(
    elementOf(
      HTMLInputElement,
      trigger
        .element()
        .closest("[data-slot=file-input]")
        ?.querySelector(":scope > input[data-slot=file-input-input]")
    )
  );

const DEVICE_ID_LENGTH = 8;

/** A database no other test opens, for `openLocalCopy`: short, as a database path holds 64 characters at most. */
export const newDevice = () =>
  `d-${crypto.randomUUID().slice(0, DEVICE_ID_LENGTH)}.sqlite`;
