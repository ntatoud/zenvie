import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  HeadContent,
  Outlet,
  RouterProvider,
} from "@tanstack/react-router";
import { describe, expect, it } from "vite-plus/test";
import { render } from "vitest-browser-react";

import { usePageTitle } from "#/modules/app/use-page-title.ts";

/** The route's own title; a Language switch changes it. */
let friendsLabel = "Friends";

const FriendPage = () => {
  usePageTitle("Alice's Wishlist", friendsLabel);

  return <h1>Alice</h1>;
};

/** The `head` of both routes: the same title. */
const head = () => ({ meta: [{ title: `${friendsLabel} | Zenvie` }] });

const renderAt = async (path: string) => {
  const rootRoute = createRootRoute({
    component: () => (
      <>
        <HeadContent />
        <Outlet />
      </>
    ),
  });

  const router = createRouter({
    history: createMemoryHistory({ initialEntries: [path] }),
    routeTree: rootRoute.addChildren([
      createRoute({
        component: () => <h1>Friends</h1>,
        getParentRoute: () => rootRoute,
        head,
        path: "/friends",
      }),
      createRoute({
        component: FriendPage,
        getParentRoute: () => rootRoute,
        head,
        path: "/friends/alice",
      }),
    ]),
  });

  await render(<RouterProvider router={router} />);

  return router;
};

describe(usePageTitle, () => {
  it("titles the tab with the page's data", async () => {
    friendsLabel = "Friends";
    await renderAt("/friends/alice");

    await expect
      .poll(() => document.title)
      .toBe("Alice's Wishlist | Friends | Zenvie");
  });

  it("gives the tab back to the route's title when the page leaves", async () => {
    friendsLabel = "Friends";
    const router = await renderAt("/friends/alice");

    await expect
      .poll(() => document.title)
      .toBe("Alice's Wishlist | Friends | Zenvie");

    await router.navigate({ to: "/friends" });

    await expect.poll(() => document.title).toBe("Friends | Zenvie");
  });

  it("titles the tab again once the route's head is retitled", async () => {
    friendsLabel = "Friends";
    const router = await renderAt("/friends/alice");

    await expect
      .poll(() => document.title)
      .toBe("Alice's Wishlist | Friends | Zenvie");

    // A Language switch: every `head` runs again with new words.
    friendsLabel = "Ami·es";
    await router.invalidate();

    await expect
      .poll(() => document.title)
      .toBe("Alice's Wishlist | Ami·es | Zenvie");
  });
});
