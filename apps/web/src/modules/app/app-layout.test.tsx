import {
  QueryClient,
  QueryClientProvider,
  focusManager,
} from "@tanstack/react-query";
import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  Outlet,
  RouterProvider,
} from "@tanstack/react-router";
import { Schema } from "effect";
import { describe, expect, it, onTestFinished, vi } from "vite-plus/test";
import { page } from "vite-plus/test/browser";
import { render } from "vitest-browser-react";

import type { User } from "@zenvie/contracts/auth/current-user";

import { stubApi } from "#/lib/test-utils.tsx";
import { AppLayout } from "#/modules/app/app-layout.tsx";

const ada: typeof User.Type = {
  displayName: "Ada Lovelace",
  email: "ada@example.com",
  handle: "ada",
  id: "0196f0c4-0000-7000-8000-000000000001",
  pictureHash: null,
  role: null,
};

/** An Admin: her Role grants `users:list`, the Permission of Admin. */
const grace: typeof User.Type = {
  displayName: "Grace Hopper",
  email: "grace@example.com",
  handle: "grace",
  id: "0196f0c4-0000-7000-8000-000000000002",
  pictureHash: null,
  role: "admin",
};

const decodeRoute = Schema.decodeUnknownSync(
  Schema.Struct({ context: Schema.Struct({ route: Schema.String }) })
);

const PAGES = [
  { heading: "My Wishlists page", path: "/" },
  { heading: "Friends page", path: "/friends" },
  { heading: "Reserved page", path: "/reserved" },
  { heading: "Notifications page", path: "/notifications" },
  { heading: "Account page", path: "/account" },
] as const;

/** The layout around a page per tab, opened on `path`. */
const renderAt = async (
  path: string,
  {
    user = ada,
    christmas = false,
  }: {
    readonly user?: typeof User.Type;
    readonly christmas?: boolean;
  } = {}
) => {
  const rootRoute = createRootRoute({
    beforeLoad: () => ({ featureFlags: { "christmas-theme": christmas } }),
    component: () => (
      <AppLayout user={user}>
        <Outlet />
      </AppLayout>
    ),
  });

  const router = createRouter({
    history: createMemoryHistory({ initialEntries: [path] }),
    routeTree: rootRoute.addChildren([
      ...PAGES.map(({ heading, path: pagePath }) =>
        createRoute({
          component: () => <h1>{heading}</h1>,
          getParentRoute: () => rootRoute,
          path: pagePath,
        })
      ),
      createRoute({
        component: () => <h1>One Wishlist page</h1>,
        getParentRoute: () => rootRoute,
        path: "/wishlists/$id",
      }),
    ]),
  });

  await render(
    <QueryClientProvider client={new QueryClient()}>
      <RouterProvider router={router} />
    </QueryClientProvider>
  );

  return router;
};

/**
 * Answers the unread count with `counts`, one read after another (the last
 * one stays). Returns how many reads it answered.
 */
const serveUnreadCount = (counts: readonly number[]) => {
  const reads = { count: 0 };

  stubApi(({ path }) => {
    if (path !== "/api/notifications/unread-count") {
      return { status: 404 };
    }

    const count = counts[Math.min(reads.count, counts.length - 1)] ?? 0;
    reads.count += 1;

    return { body: { count }, status: 200 };
  });

  return reads;
};

const PHONE = { height: 800, width: 390 };

/** The Notifications tab of a phone, named with its unread count when it shows one. */
const notificationsTab = (name = "Notifications") =>
  page.getByRole("navigation", { name: "Tabs" }).getByRole("link", { name });

const DESKTOP = { height: 800, width: 1280 };

/** `renderAt` on a phone. */
const renderOnPhone = async (path: string) => {
  await page.viewport(PHONE.width, PHONE.height);

  return await renderAt(path);
};

/** `renderAt` from a desktop width. */
const renderOnDesktop = async (
  path: string,
  options?: Parameters<typeof renderAt>[1]
) => {
  await page.viewport(DESKTOP.width, DESKTOP.height);

  return await renderAt(path, options);
};

/** The `href` of the bottom tabs marked as the current page. */
const currentTabs = () =>
  page
    .getByRole("navigation", { name: "Tabs" })
    .getByRole("link")
    .elements()
    .filter((link) => link.getAttribute("aria-current") === "page")
    .map((link) => link.getAttribute("href"));

describe("on a phone", () => {
  it("shows a bottom tab per page, and no top bar", async () => {
    await renderOnPhone("/");

    const tabs = page.getByRole("navigation", { name: "Tabs" });

    await expect.element(tabs).toBeVisible();
    await expect
      .element(
        page.getByRole("navigation", { includeHidden: true, name: "Main" })
      )
      .not.toBeVisible();

    const hrefs = tabs
      .getByRole("link")
      .elements()
      .map((link) => [link.textContent, link.getAttribute("href")]);

    expect(hrefs).toStrictEqual([
      ["My Wishlists", "/"],
      ["Friends", "/friends"],
      ["Reserved", "/reserved"],
      ["Notifications", "/notifications"],
      ["Account", "/account"],
    ]);
  });

  it.each(PAGES)("marks the tab of $path as current", async ({ path }) => {
    await renderOnPhone(path);

    expect(currentTabs()).toStrictEqual([path]);
  });

  it("marks My Wishlists as current on one of my Wishlists", async () => {
    await renderOnPhone("/wishlists/0196f0c4-0000-7000-8000-00000000000a");

    expect(currentTabs()).toStrictEqual(["/"]);
  });

  it("shows the User's mark in the Account tab", async () => {
    await renderOnPhone("/");

    const mark = page
      .getByRole("navigation", { name: "Tabs" })
      .getByRole("link", { name: "Account" })
      .getByRole("presentation");

    await expect.element(mark).toBeVisible();
  });

  it("shows the User's Profile picture in the Account tab", async () => {
    await page.viewport(PHONE.width, PHONE.height);
    await renderAt("/", { user: { ...ada, pictureHash: "0123abcd" } });

    expect(
      page
        .getByRole("navigation", { name: "Tabs" })
        .getByRole("link", { name: "Account" })
        .element()
        .querySelector('img[src^="/api/"]')
    ).toHaveAttribute("src", `/api/users/${ada.id}/picture/0123abcd`);
  });

  it("opens the page of a tab", async () => {
    await renderOnPhone("/");

    const tabs = page.getByRole("navigation", { name: "Tabs" });
    await tabs.getByRole("link", { name: "Reserved" }).click();

    await expect
      .element(page.getByRole("heading", { name: "Reserved page" }))
      .toBeVisible();
    await expect
      .element(tabs.getByRole("link", { name: "Reserved" }))
      .toHaveAttribute("aria-current", "page");
  });
});

describe("on a phone, the Notifications tab", () => {
  it.each([
    [3, "Notifications 3 unread", "3"],
    [12, "Notifications 12 unread", "9+"],
  ])("shows %i unread as %s on its icon", async (count, name, badge) => {
    serveUnreadCount([count]);

    await renderOnPhone("/");

    await expect.element(notificationsTab(name).getByText(badge)).toBeVisible();
  });

  it("shows no badge with none unread", async () => {
    const reads = serveUnreadCount([0]);

    await renderOnPhone("/");

    await vi.waitFor(() => {
      expect(reads.count).toBeGreaterThan(0);
    });
    await expect
      .poll(() => notificationsTab().element().textContent)
      .toBe("Notifications");
  });

  it("reads the count again on each navigation", async () => {
    serveUnreadCount([1, 2]);
    await renderOnPhone("/");
    await expect
      .element(notificationsTab("Notifications 1 unread"))
      .toBeVisible();

    await page
      .getByRole("navigation", { name: "Tabs" })
      .getByRole("link", { name: "Reserved" })
      .click();

    await expect
      .element(notificationsTab("Notifications 2 unread"))
      .toBeVisible();
  });

  it("reads the count again when the window gets the focus back", async () => {
    serveUnreadCount([1, 4]);
    await renderOnPhone("/");
    await expect
      .element(notificationsTab("Notifications 1 unread"))
      .toBeVisible();
    onTestFinished(() => {
      focusManager.setFocused(undefined);
    });

    focusManager.setFocused(false);
    focusManager.setFocused(true);

    await expect
      .element(notificationsTab("Notifications 4 unread"))
      .toBeVisible();
  });
});

describe("from a desktop width, the bell", () => {
  it("leads to Notifications with the unread count", async () => {
    serveUnreadCount([5]);

    await renderOnDesktop("/");

    await expect
      .element(
        page
          .getByRole("banner")
          .getByRole("link", { name: "Notifications 5 unread" })
      )
      .toHaveAttribute("href", "/notifications");
  });
});

describe("from a desktop width", () => {
  it("shows a top bar with the app name and the pages, and no bottom tabs", async () => {
    await renderOnDesktop("/friends");

    const main = page.getByRole("navigation", { name: "Main" });

    await expect.element(main).toBeVisible();
    await expect
      .element(page.getByRole("img", { name: "Zenvie" }))
      .toBeVisible();
    await expect
      .element(
        page.getByRole("navigation", { includeHidden: true, name: "Tabs" })
      )
      .not.toBeVisible();

    const links = main
      .getByRole("link")
      .elements()
      .map((link) => [
        link.textContent,
        link.getAttribute("href"),
        link.getAttribute("aria-current"),
      ]);

    expect(links).toStrictEqual([
      ["My Wishlists", "/", null],
      ["Friends", "/friends", "page"],
      ["Reserved", "/reserved", null],
    ]);
  });
});

describe("from a desktop width, the avatar menu", () => {
  it("shows the User's generated picture without a Profile picture", async () => {
    await renderOnDesktop("/");

    const menu = page.getByRole("button", { name: "Account menu" });
    await expect.element(menu.getByRole("presentation")).toBeVisible();
    expect(menu.element().querySelector('img[src^="/api/"]')).toBeNull();
  });

  it("shows the User's Profile picture", async () => {
    await renderOnDesktop("/", { user: { ...ada, pictureHash: "0123abcd" } });

    expect(
      page
        .getByRole("button", { name: "Account menu" })
        .element()
        .querySelector('img[src^="/api/"]')
    ).toHaveAttribute("src", `/api/users/${ada.id}/picture/0123abcd`);
  });

  it("opens Account from the avatar menu", async () => {
    await renderOnDesktop("/");

    await page.getByRole("button", { name: "Account menu" }).click();
    await page.getByRole("menuitem", { name: "Account" }).click();

    await expect
      .element(page.getByRole("heading", { name: "Account page" }))
      .toBeVisible();
  });

  it("opens Send feedback from the avatar menu, with the pattern of the page under it", async () => {
    const routes: string[] = [];
    stubApi(({ body }) => {
      routes.push(decodeRoute(body).context.route);

      return { body: { issueUrl: null }, status: 200 };
    });
    await renderOnDesktop("/wishlists/0196f0c4-0000-7000-8000-00000000000a");

    await page.getByRole("button", { name: "Account menu" }).click();
    await page.getByRole("menuitem", { name: "Send feedback" }).click();
    const dialog = page.getByRole("dialog", { name: "Send feedback" });
    await dialog
      .getByRole("textbox", { name: "Your message" })
      .fill("The share link opens a blank page.");
    await dialog.getByRole("button", { name: "Send" }).click();

    await expect.element(dialog).not.toBeInTheDocument();
    expect(routes).toStrictEqual(["/wishlists/$id"]);
  });

  it("offers Admin in the avatar menu to a User who holds its Permission", async () => {
    await renderOnDesktop("/", { user: grace });

    await page.getByRole("button", { name: "Account menu" }).click();

    await expect
      .element(page.getByRole("menuitem", { name: "Admin" }))
      .toHaveAttribute("href", "/admin");
  });

  it("offers Sign out in the avatar menu, and no Admin to a User without its Permission", async () => {
    await renderOnDesktop("/");

    await page.getByRole("button", { name: "Account menu" }).click();

    await expect
      .element(page.getByRole("menuitem", { name: "Sign out" }))
      .toBeVisible();
    await expect
      .element(page.getByRole("menuitem", { name: "Admin" }))
      .not.toBeInTheDocument();
  });
});

describe("in the Christmas theme", () => {
  it("lets it snow from the logo of the top bar", async () => {
    await renderOnDesktop("/", { christmas: true });

    await expect
      .element(page.getByRole("button", { name: "Let it snow" }))
      .toBeVisible();
  });

  it("keeps the logo a picture without it", async () => {
    await renderOnDesktop("/");

    await expect
      .element(page.getByRole("img", { name: "Zenvie" }))
      .toBeVisible();
    await expect
      .element(page.getByRole("button", { name: "Let it snow" }))
      .not.toBeInTheDocument();
  });
});
