import { onlineManager, QueryClient } from "@tanstack/react-query";
import {
  createMemoryHistory,
  createRootRouteWithContext,
  createRoute,
  createRouter,
  Outlet,
  RouterProvider,
} from "@tanstack/react-router";
import { Deferred, Effect, Schema } from "effect";
import { describe, expect, it, onTestFinished, vi } from "vite-plus/test";
import { page } from "vite-plus/test/browser";
import { render } from "vitest-browser-react";

import { readCachedFirst } from "#/lib/read-cached-first.ts";

const FLAGS_KEY = ["flags"] as const;

const newQueryClient = () =>
  new QueryClient({ defaultOptions: { queries: { retry: false } } });

const read = async (queryClient: QueryClient, queryFn: () => Promise<string>) =>
  await readCachedFirst(
    queryClient,
    { queryFn, queryKey: FLAGS_KEY, staleTime: 60_000 },
    "fallback"
  );

const decodeFlags = Schema.decodeUnknownSync(
  Schema.Struct({ flags: Schema.String })
);

const stalled = async () => await Effect.runPromise(Effect.never);

const renderRouter = async (
  queryClient: QueryClient,
  queryFn: () => Promise<string>
) => {
  const rootRoute = createRootRouteWithContext<{ queryClient: QueryClient }>()({
    beforeLoad: async ({ context }) => ({
      flags: await read(context.queryClient, queryFn),
    }),
    component: Outlet,
  });

  const Flags = ({ heading }: { readonly heading: string }) => {
    const { flags } = decodeFlags(rootRoute.useRouteContext());

    return <h1>{`${heading}: ${flags}`}</h1>;
  };

  const pageRoute = (path: "/" | "/friends", heading: string) =>
    createRoute({
      component: () => <Flags heading={heading} />,
      getParentRoute: () => rootRoute,
      path,
    });

  const router = createRouter({
    context: { queryClient },
    history: createMemoryHistory({ initialEntries: ["/"] }),
    routeTree: rootRoute.addChildren([
      pageRoute("/", "Wishlists"),
      pageRoute("/friends", "Friends"),
    ]),
  });

  await render(<RouterProvider router={router} />);

  return router;
};

describe("reading cached first, in the browser", () => {
  it("lets a navigation through on the cached data while the read stalls", async () => {
    const queryClient = newQueryClient();
    queryClient.setQueryData(FLAGS_KEY, "cached", { updatedAt: 0 });

    const router = await renderRouter(queryClient, stalled);
    await expect
      .element(page.getByRole("heading", { name: "Wishlists: cached" }))
      .toBeVisible();

    await router.navigate({ to: "/friends" });

    await expect
      .element(page.getByRole("heading", { name: "Friends: cached" }))
      .toBeVisible();
  });

  it("waits for the first read with nothing cached", async () => {
    await renderRouter(
      newQueryClient(),
      async () => await Promise.resolve("read")
    );

    await expect
      .element(page.getByRole("heading", { name: "Wishlists: read" }))
      .toBeVisible();
  });

  it("answers the fallback at once with no network, rather than waiting for it", async () => {
    onlineManager.setOnline(false);
    onTestFinished(() => {
      onlineManager.setOnline(true);
    });
    const queryClient = newQueryClient();

    await expect(
      read(queryClient, async () => await Promise.resolve("read"))
    ).resolves.toBe("fallback");
  });

  it("answers the fallback after one failed try, even when the network seems up", async () => {
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: 3, retryDelay: 60_000 } },
    });

    let tries = 0;

    const failing = async () => {
      tries += 1;

      return await Promise.reject(new Error("down"));
    };

    await expect(read(queryClient, failing)).resolves.toBe("fallback");
    expect(tries).toBe(1);
  });

  it("answers stale data at once, and reads it again in the background", async () => {
    const queryClient = newQueryClient();
    queryClient.setQueryData(FLAGS_KEY, "cached", { updatedAt: 0 });

    await expect(
      read(queryClient, async () => await Promise.resolve("read"))
    ).resolves.toBe("cached");

    await vi.waitFor(() => {
      expect(queryClient.getQueryData(FLAGS_KEY)).toBe("read");
    });
  });

  it("keeps the cached data when the read in the background fails", async () => {
    const queryClient = newQueryClient();
    queryClient.setQueryData(FLAGS_KEY, "cached", { updatedAt: 0 });

    const reported = Effect.runSync(Deferred.make<unknown>());

    const onError = (event: ErrorEvent) => {
      event.preventDefault();
      Effect.runSync(Deferred.succeed(reported, event.error));
    };

    globalThis.addEventListener("error", onError);
    onTestFinished(() => {
      globalThis.removeEventListener("error", onError);
    });

    await expect(
      read(queryClient, async () => await Promise.reject(new Error("down")))
    ).resolves.toBe("cached");

    await expect(
      Effect.runPromise(Deferred.await(reported))
    ).resolves.toStrictEqual(new Error("down"));
    await vi.waitFor(() => {
      expect(queryClient.getQueryState(FLAGS_KEY)?.fetchStatus).toBe("idle");
    });
    expect(queryClient.getQueryData(FLAGS_KEY)).toBe("cached");
  });
});
