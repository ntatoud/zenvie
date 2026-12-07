import { QueryClient } from "@tanstack/react-query";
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

import { readWithoutWaiting } from "#/lib/read-without-waiting.ts";

const FLAGS_KEY = ["flags"] as const;

const newQueryClient = () =>
  new QueryClient({ defaultOptions: { queries: { retry: false } } });

const read = async (queryClient: QueryClient, queryFn: () => Promise<string>) =>
  await readWithoutWaiting(
    queryClient,
    { queryFn, queryKey: FLAGS_KEY, staleTime: 60_000 },
    "fallback"
  );

// An unregistered router types its route context as `any`.
const decodeFlags = Schema.decodeUnknownSync(
  Schema.Struct({ flags: Schema.String })
);

/** A read that never answers, as a database still waking up. */
const stalled = async (): Promise<string> =>
  await Effect.runPromise(Effect.never);

/**
 * A root route that reads the flags as `__root.tsx` does, over two pages that
 * show them, opened on the first.
 */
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

describe("reading without waiting, in the browser", () => {
  it("lets a navigation through on the fallback while the read stalls, with nothing cached", async () => {
    const router = await renderRouter(newQueryClient(), stalled);
    await expect
      .element(page.getByRole("heading", { name: "Wishlists: fallback" }))
      .toBeVisible();

    await router.navigate({ to: "/friends" });

    await expect
      .element(page.getByRole("heading", { name: "Friends: fallback" }))
      .toBeVisible();
  });

  it("answers the read at the next navigation once it lands", async () => {
    const queryClient = newQueryClient();

    const router = await renderRouter(
      queryClient,
      async () => await Promise.resolve("read")
    );

    await vi.waitFor(() => {
      expect(queryClient.getQueryData(FLAGS_KEY)).toBe("read");
    });

    await router.navigate({ to: "/friends" });

    await expect
      .element(page.getByRole("heading", { name: "Friends: read" }))
      .toBeVisible();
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
