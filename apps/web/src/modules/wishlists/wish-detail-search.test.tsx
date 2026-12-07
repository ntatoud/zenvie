import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  RouterProvider,
  useNavigate,
} from "@tanstack/react-router";
import { Schema } from "effect";
import { describe, expect, it } from "vite-plus/test";
import { page } from "vite-plus/test/browser";
import { render } from "vitest-browser-react";

import {
  useWishDetailSearch,
  WishDetailSearch,
} from "#/modules/wishlists/wish-detail-search.ts";

const root = createRootRoute();

const home = createRoute({
  component: () => <p>Home</p>,
  getParentRoute: () => root,
  path: "/",
});

const Wishes = () => {
  const navigate = useNavigate({ from: "/wishlists/$id" });

  const detail = useWishDetailSearch(wishes.useSearch(), async (options) => {
    await navigate(options);
  });

  return (
    <>
      <output>{detail.openId ?? "none"}</output>
      <button
        onClick={() => {
          detail.onOpenChange("a");
        }}
        type="button"
      >
        Open a
      </button>
      <button
        onClick={() => {
          detail.onOpenChange("b");
        }}
        type="button"
      >
        Open b
      </button>
      <button
        onClick={() => {
          detail.onOpenChange(null);
        }}
        type="button"
      >
        Close
      </button>
    </>
  );
};

const wishes = createRoute({
  component: Wishes,
  getParentRoute: () => root,
  path: "/wishlists/$id",
  validateSearch: Schema.toStandardSchemaV1(WishDetailSearch),
});

const renderAt = async (start: string) => {
  const router = createRouter({
    history: createMemoryHistory({ initialEntries: ["/", start] }),
    routeTree: root.addChildren([home, wishes]),
  });

  router.history.go(1);
  await render(<RouterProvider router={router} />);
  await expect.element(page.getByRole("status")).toBeInTheDocument();

  return router;
};

const shown = () => page.getByRole("status");

describe("the open Wish of a page, in its search", () => {
  it("leaves no extra history entry once its detail is closed", async () => {
    const router = await renderAt("/wishlists/w");

    await page.getByRole("button", { name: "Open a" }).click();
    await expect.element(shown()).toHaveTextContent("a");
    await page.getByRole("button", { name: "Close" }).click();
    await expect.element(shown()).toHaveTextContent("none");

    router.history.back();
    await expect.element(page.getByText("Home")).toBeVisible();
  });

  it("closes the detail on Back", async () => {
    const router = await renderAt("/wishlists/w");

    await page.getByRole("button", { name: "Open a" }).click();
    await expect.element(shown()).toHaveTextContent("a");

    router.history.back();
    await expect.element(shown()).toHaveTextContent("none");
  });

  it("replaces the open Wish with another, so Back closes the detail", async () => {
    const router = await renderAt("/wishlists/w");

    await page.getByRole("button", { name: "Open a" }).click();
    await page.getByRole("button", { name: "Open b" }).click();
    await expect.element(shown()).toHaveTextContent("b");

    router.history.back();
    await expect.element(shown()).toHaveTextContent("none");
  });

  it("stays on the page when closing a detail opened from a link", async () => {
    const router = await renderAt("/wishlists/w?wish=a");

    await expect.element(shown()).toHaveTextContent("a");
    await page.getByRole("button", { name: "Close" }).click();
    await expect.element(shown()).toHaveTextContent("none");
    expect(router.state.location.pathname).toBe("/wishlists/w");

    router.history.back();
    await expect.element(page.getByText("Home")).toBeVisible();
  });
});
