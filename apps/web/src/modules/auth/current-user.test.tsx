import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  RouterProvider,
} from "@tanstack/react-router";
import { describe, expect, it } from "vite-plus/test";
import { page } from "vite-plus/test/browser";
import { render } from "vitest-browser-react";

import {
  currentUserQueryOptions,
  useSwitchUser,
} from "#/modules/auth/current-user.ts";
import { featureFlagsQueryOptions } from "#/modules/feature-flags/feature-flags.ts";

const TOUR_ON = {
  "christmas-theme": false,
  contributions: false,
  "password-reset": false,
  tour: true,
};

const SwitchButton = () => {
  const switchUser = useSwitchUser();

  return (
    <button
      onClick={() => {
        void switchUser("/home");
      }}
      type="button"
    >
      Switch
    </button>
  );
};

const renderSwitch = async () => {
  const queryClient = new QueryClient();

  queryClient.setQueryData(currentUserQueryOptions.queryKey, null);
  queryClient.setQueryData(featureFlagsQueryOptions.queryKey, TOUR_ON);
  queryClient.setQueryData(["wishlists"], []);

  const rootRoute = createRootRoute();

  const start = createRoute({
    component: SwitchButton,
    getParentRoute: () => rootRoute,
    path: "/",
  });

  const home = createRoute({
    component: () => <p>Home</p>,
    getParentRoute: () => rootRoute,
    path: "/home",
  });

  const router = createRouter({
    history: createMemoryHistory({ initialEntries: ["/"] }),
    routeTree: rootRoute.addChildren([start, home]),
  });

  await render(
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>
  );

  await page.getByRole("button", { name: "Switch" }).click();
  await expect.element(page.getByText("Home")).toBeVisible();

  return queryClient;
};

describe(useSwitchUser, () => {
  it("drops the current User and the User's data", async () => {
    const queryClient = await renderSwitch();

    expect(
      queryClient.getQueryData(currentUserQueryOptions.queryKey)
    ).toBeUndefined();
    expect(queryClient.getQueryData(["wishlists"])).toBeUndefined();
  });

  it("keeps the Feature flags, so the Tour after Sign-up is still on", async () => {
    const queryClient = await renderSwitch();

    expect(
      queryClient.getQueryData(featureFlagsQueryOptions.queryKey)
    ).toStrictEqual(TOUR_ON);
  });
});
