import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  Outlet,
  RouterProvider,
} from "@tanstack/react-router";
import { describe, expect, it, onTestFinished, vi } from "vite-plus/test";
import { page } from "vite-plus/test/browser";
import { render } from "vitest-browser-react";

import type { Notification } from "@zenvie/contracts/notifications/notification";
import { Toaster } from "@zenvie/ui/toast";

import { NotificationsPage } from "#/modules/notifications/notifications-page.tsx";

vi.setConfig({ testTimeout: 15_000 });

type NotificationJson = typeof Notification.Encoded;

/** 12 hex digits made of `handle`, for the uuids the API sends. */
const hexOf = (handle: string) =>
  [...new TextEncoder().encode(handle)]
    .map((byte) => byte.toString(16))
    .join("")
    .padStart(12, "0")
    .slice(-12);

const HOUR = 3_600_000;

/**
 * A Notification that the User is now Friends with `handle`, unread and a
 * minute old unless told.
 */
const newFriend = (
  handle: string,
  {
    read = false,
    hoursAgo = 1 / 60,
  }: { readonly read?: boolean; readonly hoursAgo?: number } = {}
): NotificationJson => ({
  friend: {
    displayName: handle,
    handle,
    id: `0196f0c4-0000-7000-8000-${hexOf(handle)}`,
    pictureHash: null,
  },
  id: `0196f0c4-0000-7000-9000-${hexOf(handle)}`,
  kind: "new-friend",
  read,
  updatedAt: new Date(Date.now() - hoursAgo * HOUR),
});

/** The fields every Notification has: unread, a minute old. */
const unread = (id: number) => ({
  id: `0196f0c4-0000-7000-a000-${String(id).padStart(12, "0")}`,
  read: false,
  updatedAt: new Date(Date.now() - HOUR / 60),
});

const WISHLIST_ID = "0196f0c4-0000-7000-b000-000000000001";

/** An unread Notification that `handle` shared the Wishlist `name`. */
const sharedWishlist = (handle: string, name: string): NotificationJson => ({
  ...unread(9),
  kind: "shared-wishlist",
  owner: {
    displayName: handle,
    handle,
    id: `0196f0c4-0000-7000-8000-${hexOf(handle)}`,
    pictureHash: null,
  },
  wishlist: { id: WISHLIST_ID, name },
});

/** An unread Notification that `reserver` reserved the reader's Secret Wish on @alice's Wishlist. */
const secretWishReserved = (reserver: string): NotificationJson => ({
  ...unread(10),
  kind: "secret-wish-reserved",
  owner: { handle: "alice" },
  reserver: {
    displayName: reserver,
    handle: reserver,
    id: `0196f0c4-0000-7000-8000-${hexOf(reserver)}`,
    pictureHash: null,
  },
  wish: { title: "Concert tickets" },
  wishlistId: WISHLIST_ID,
});

interface Sent {
  readonly method: string;
  readonly path: string;
}

/**
 * Serves the list from `notifications` and answers every other request with
 * `status`, 204 unless told. Returns the requests other than reads.
 */
const serve = (notifications: readonly NotificationJson[], status = 204) => {
  const sent: Sent[] = [];

  onTestFinished(() => {
    vi.unstubAllGlobals();
  });
  vi.stubGlobal(
    "fetch",
    vi.fn<typeof fetch>(async (input, init) => {
      await Promise.resolve();

      const request = new Request(input, init);
      const path = new URL(request.url).pathname;

      if (request.method === "GET") {
        return Response.json(notifications);
      }

      sent.push({ method: request.method, path });

      return new Response(null, { status });
    })
  );

  return sent;
};

const PHONE = { height: 800, width: 390 };
const DESKTOP = { height: 800, width: 1280 };

/** The page at `/notifications`, from a desktop width unless told. */
const renderPage = async ({ width, height } = DESKTOP) => {
  await page.viewport(width, height);

  const rootRoute = createRootRoute({ component: Outlet });

  const router = createRouter({
    history: createMemoryHistory({ initialEntries: ["/notifications"] }),
    routeTree: rootRoute.addChildren([
      createRoute({
        component: NotificationsPage,
        getParentRoute: () => rootRoute,
        path: "/notifications",
      }),
      createRoute({
        component: () => <h1>Friend page</h1>,
        getParentRoute: () => rootRoute,
        path: "/friends/$handle",
      }),
      createRoute({
        component: () => <h1>Reserved page</h1>,
        getParentRoute: () => rootRoute,
        path: "/reserved",
      }),
      createRoute({
        component: () => <h1>Wishlist page</h1>,
        getParentRoute: () => rootRoute,
        path: "/friends/$handle/$wishlistId",
      }),
    ]),
  });

  await render(
    <QueryClientProvider client={new QueryClient()}>
      <RouterProvider router={router} />
      <Toaster />
    </QueryClientProvider>
  );

  return router;
};

const group = (name: string) => page.getByRole("region", { name });

const item = (text: string) =>
  page.getByRole("listitem").filter({ hasText: text });

describe("the Notifications page", () => {
  it("says there is none yet", async () => {
    serve([]);

    await renderPage();

    await expect.element(page.getByText("No Notifications")).toBeVisible();
  });

  it("words a new Friend in the reader's Language, an unread one marked", async () => {
    serve([newFriend("alice"), newFriend("bob", { read: true })]);

    await renderPage();

    await expect
      .element(item("You're now Friends with @alice").getByText("Unread"))
      .toBeInTheDocument();
    await expect
      .element(item("You're now Friends with @bob").getByText("Unread"))
      .not.toBeInTheDocument();
  });

  it("words each Reservation Notification in the reader's Language", async () => {
    serve([
      {
        ...unread(1),
        kind: "wish-changed",
        ownerName: "Alice",
        wishTitle: "Lego",
      },
      {
        ...unread(2),
        kind: "wish-archived",
        ownerName: "Alice",
        reason: "Received",
        wishTitle: "Kite",
      },
      {
        ...unread(3),
        kind: "wish-archived",
        ownerName: "Alice",
        reason: "AlreadyHave",
        wishTitle: "Scarf",
      },
      {
        ...unread(4),
        kind: "wish-archived",
        ownerName: "Alice",
        reason: "NoLongerWanted",
        wishTitle: "Mug",
      },
      {
        ...unread(5),
        kind: "wish-deleted",
        ownerName: "Alice",
        wishTitle: "Puzzle",
      },
      {
        ...unread(6),
        kind: "wishlist-deleted",
        ownerName: "Alice",
        wishlistName: "Birthday",
      },
      { ...unread(7), friendName: "Bob", kind: "reservations-cancelled" },
      { ...unread(8), friendName: "Chloe", kind: "friend-left" },
    ]);

    await renderPage();

    const texts = [
      "Alice changed Lego, which you reserved",
      "Alice received Kite, which you reserved",
      "Alice already has Scarf, which you reserved",
      "Alice no longer wants Mug, which you reserved",
      "Alice removed Puzzle, which you reserved",
      "Alice deleted the Wishlist Birthday, where you reserved Wishes",
      "You and Bob are no longer Friends; your Reservations on their Wishlists ended",
      "Chloe left Zenvie; your Reservations on their Wishlists ended",
    ];

    await Promise.all(
      texts.map(async (text) => {
        await expect.element(item(text)).toBeVisible();
      })
    );
  });

  it("marks a Reservation Notification read and opens Reserved", async () => {
    const changed = {
      ...unread(1),
      kind: "wish-changed",
      ownerName: "Alice",
      wishTitle: "Lego",
    } satisfies NotificationJson;

    const sent = serve([changed]);
    const router = await renderPage();

    await item("Lego").getByRole("link").click();

    await expect
      .element(page.getByRole("heading", { name: "Reserved page" }))
      .toBeVisible();
    expect(router.state.location.pathname).toBe("/reserved");
    await vi.waitFor(() => {
      expect(sent).toStrictEqual([
        { method: "POST", path: `/api/notifications/${changed.id}/read` },
      ]);
    });
  });

  it("groups them by age under headings, each saying how long ago", async () => {
    serve([
      newFriend("alice", { hoursAgo: 0 }),
      newFriend("bob", { hoursAgo: 72 }),
      newFriend("chloe", { hoursAgo: 24 * 20 }),
    ]);

    await renderPage();

    await expect
      .element(group("Today").getByText("You're now Friends with @alice"))
      .toBeInTheDocument();
    await expect
      .element(group("Today").getByText("now", { exact: true }))
      .toBeInTheDocument();
    await expect
      .element(group("Last 7 days").getByText("3 days ago"))
      .toBeInTheDocument();
    await expect
      .element(group("Earlier").getByText("2 wk. ago"))
      .toBeInTheDocument();
  });

  it("marks an unread one read and opens the Friend's page", async () => {
    const sent = serve([newFriend("alice")]);
    const router = await renderPage();

    await item("@alice").getByRole("link").click();

    await expect
      .element(page.getByRole("heading", { name: "Friend page" }))
      .toBeVisible();
    expect(router.state.location.pathname).toBe("/friends/alice");
    await vi.waitFor(() => {
      expect(sent).toStrictEqual([
        {
          method: "POST",
          path: `/api/notifications/${newFriend("alice").id}/read`,
        },
      ]);
    });
  });

  it("words a shared Wishlist with its name, and opens it", async () => {
    const sent = serve([sharedWishlist("alice", "Birthday")]);
    const router = await renderPage();

    const shared = item("@alice shared a Wishlist with you: Birthday");
    await expect.element(shared.getByText("Unread")).toBeInTheDocument();
    await shared.getByRole("link").click();

    await expect
      .element(page.getByRole("heading", { name: "Wishlist page" }))
      .toBeVisible();
    expect(router.state.location.pathname).toBe(
      `/friends/alice/${WISHLIST_ID}`
    );
    await vi.waitFor(() => {
      expect(sent).toStrictEqual([
        {
          method: "POST",
          path: `/api/notifications/${unread(9).id}/read`,
        },
      ]);
    });
  });

  it("words a Secret Wish reserved, marks it read and opens its Wishlist", async () => {
    const sent = serve([secretWishReserved("bob")]);
    const router = await renderPage();

    const row = item(
      "@bob reserved your Secret Wish Concert tickets for @alice"
    );

    await expect
      .element(row.getByRole("emphasis"))
      .toHaveTextContent("Concert tickets");

    await row.getByRole("link").click();

    await expect
      .element(page.getByRole("heading", { name: "Wishlist page" }))
      .toBeVisible();
    expect(router.state.location.pathname).toBe(
      `/friends/alice/${WISHLIST_ID}`
    );
    await vi.waitFor(() => {
      expect(sent).toStrictEqual([
        {
          method: "POST",
          path: `/api/notifications/${secretWishReserved("bob").id}/read`,
        },
      ]);
    });
  });

  it("marks nothing when opening a read one", async () => {
    const sent = serve([newFriend("bob", { read: true })]);
    await renderPage();

    await item("@bob").getByRole("link").click();

    await expect
      .element(page.getByRole("heading", { name: "Friend page" }))
      .toBeVisible();
    expect(sent).toStrictEqual([]);
  });

  it("deletes one with its ×", async () => {
    const sent = serve([newFriend("alice")]);
    await renderPage();

    await item("@alice")
      .getByRole("button", { name: "Delete this Notification" })
      .click();

    await vi.waitFor(() => {
      expect(sent).toStrictEqual([
        {
          method: "DELETE",
          path: `/api/notifications/${newFriend("alice").id}`,
        },
      ]);
    });
  });

  it("marks all read, and deletes all read", async () => {
    const sent = serve([newFriend("alice"), newFriend("bob", { read: true })]);
    await renderPage();

    await page.getByRole("button", { name: "Mark all read" }).click();
    await page.getByRole("button", { name: "Delete all read" }).click();

    await vi.waitFor(() => {
      expect(sent).toStrictEqual([
        { method: "POST", path: "/api/notifications/read-all" },
        { method: "DELETE", path: "/api/notifications/read" },
      ]);
    });
  });

  it("greys out Mark all read with none unread, and Delete all read with none read", async () => {
    serve([newFriend("alice")]);
    await renderPage();

    await expect.element(item("@alice")).toBeVisible();
    await expect
      .element(page.getByRole("button", { name: "Mark all read" }))
      .toBeEnabled();
    await expect
      .element(page.getByRole("button", { name: "Delete all read" }))
      .toBeDisabled();
  });

  it("offers Mark all read and Delete all read in a menu on a phone", async () => {
    const sent = serve([newFriend("alice"), newFriend("bob", { read: true })]);
    await renderPage(PHONE);

    await page.getByRole("button", { name: "Notification actions" }).click();
    await page.getByRole("menuitem", { name: "Mark all read" }).click();
    await page.getByRole("button", { name: "Notification actions" }).click();
    await page.getByRole("menuitem", { name: "Delete all read" }).click();

    await vi.waitFor(() => {
      expect(sent).toStrictEqual([
        { method: "POST", path: "/api/notifications/read-all" },
        { method: "DELETE", path: "/api/notifications/read" },
      ]);
    });
  });
});
