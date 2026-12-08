import { describe, expect, it, vi } from "vite-plus/test";
import { page } from "vite-plus/test/browser";

import type { Notification } from "@zenvie/contracts/notifications/notification";

import { calls, renderRoutes, stubApi } from "#/lib/test-utils.tsx";
import { NotificationsPage } from "#/modules/notifications/notifications-page.tsx";

type NotificationJson = typeof Notification.Encoded;

const hexOf = (handle: string) =>
  [...new TextEncoder().encode(handle)]
    .map((byte) => byte.toString(16))
    .join("")
    .padStart(12, "0")
    .slice(-12);

const HOUR = 3_600_000;

const otherUser = (handle: string) => ({
  displayName: handle,
  handle,
  id: `0196f0c4-0000-7000-8000-${hexOf(handle)}`,
  pictureUrl: null,
});

const newFriend = (
  handle: string,
  {
    read = false,
    hoursAgo = 1 / 60,
  }: { readonly read?: boolean; readonly hoursAgo?: number } = {}
) =>
  ({
    friend: otherUser(handle),
    id: `0196f0c4-0000-7000-9000-${hexOf(handle)}`,
    kind: "new-friend",
    read,
    updatedAt: new Date(Date.now() - hoursAgo * HOUR),
  }) satisfies NotificationJson;

const unread = (id: number) => ({
  id: `0196f0c4-0000-7000-a000-${String(id).padStart(12, "0")}`,
  read: false,
  updatedAt: new Date(Date.now() - HOUR / 60),
});

const WISHLIST_ID = "0196f0c4-0000-7000-b000-000000000001";

const sharedWishlist = (handle: string, name: string) =>
  ({
    ...unread(9),
    kind: "shared-wishlist",
    owner: otherUser(handle),
    wishlist: { id: WISHLIST_ID, name },
  }) satisfies NotificationJson;

const secretWishReserved = (reserver: string) =>
  ({
    ...unread(10),
    kind: "secret-wish-reserved",
    owner: { handle: "alice" },
    reserver: otherUser(reserver),
    wish: { title: "Concert tickets" },
    wishlistId: WISHLIST_ID,
  }) satisfies NotificationJson;

const friendRequest = (requester: string) =>
  ({
    ...unread(11),
    kind: "friend-request",
    requester: otherUser(requester),
  }) satisfies NotificationJson;

const friendRequestAccepted = (friend: string) =>
  ({
    ...unread(12),
    friend: otherUser(friend),
    kind: "friend-request-accepted",
  }) satisfies NotificationJson;

const serve = (notifications: readonly NotificationJson[], status = 204) =>
  stubApi(({ method }) =>
    method === "GET" ? { body: notifications, status: 200 } : { status }
  );

const PHONE = { height: 800, width: 390 };
const DESKTOP = { height: 800, width: 1280 };

const renderPage = async ({ width, height } = DESKTOP) => {
  await page.viewport(width, height);

  return await renderRoutes(
    {
      "/friends": () => <h1>Friends page</h1>,
      "/friends/$handle": () => <h1>Friend page</h1>,
      "/friends/$handle/$wishlistId": () => <h1>Wishlist page</h1>,
      "/notifications": NotificationsPage,
      "/reserved": () => <h1>Reserved page</h1>,
    },
    { at: "/notifications", toasts: true }
  );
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

  it.each([
    [
      "a Reservation Notification, and opens Reserved",
      {
        ...unread(1),
        kind: "wish-changed",
        ownerName: "Alice",
        wishTitle: "Lego",
      } satisfies NotificationJson,
      "Lego",
      "Reserved page",
      "/reserved",
    ],
    [
      "a new Friend, and opens the Friend's page",
      newFriend("alice"),
      "@alice",
      "Friend page",
      "/friends/alice",
    ],
    [
      "a Friend request, and opens the received requests",
      friendRequest("carla"),
      "@carla wants to be your Friend",
      "Friends page",
      "/friends",
      async () => {},
      "friend-requests",
    ],
    [
      "a Friend request accepted, and opens the Friend's page",
      friendRequestAccepted("dan"),
      "@dan accepted your Friend request",
      "Friend page",
      "/friends/dan",
    ],
    [
      "a shared Wishlist, worded with its name, and opens it",
      sharedWishlist("alice", "Birthday"),
      "@alice shared a Wishlist with you: Birthday",
      "Wishlist page",
      `/friends/alice/${WISHLIST_ID}`,
    ],
    [
      "a Secret Wish reserved, worded with its title, and opens its Wishlist",
      secretWishReserved("bob"),
      "@bob reserved your Secret Wish Concert tickets for @alice",
      "Wishlist page",
      `/friends/alice/${WISHLIST_ID}`,
      async (row: ReturnType<typeof item>) => {
        await expect
          .element(row.getByRole("emphasis"))
          .toHaveTextContent("Concert tickets");
      },
    ],
  ])(
    "marks %s",
    async (
      _case,
      notification,
      text,
      heading,
      pathname,
      inspect = async () => {},
      hash = ""
    ) => {
      const sent = serve([notification]);
      const router = await renderPage();

      const row = item(text);
      await expect.element(row.getByText("Unread")).toBeInTheDocument();
      await inspect(row);

      await row.getByRole("link").click();

      await expect
        .element(page.getByRole("heading", { name: heading }))
        .toBeVisible();
      expect(router.state.location.pathname).toBe(pathname);
      expect(router.state.location.hash).toBe(hash);
      await vi.waitFor(() => {
        expect(calls(sent)).toStrictEqual([
          `POST /api/notifications/${notification.id}/read`,
        ]);
      });
    }
  );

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
      expect(calls(sent)).toStrictEqual([
        `DELETE /api/notifications/${newFriend("alice").id}`,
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

  it.each([
    [
      "buttons",
      DESKTOP,
      async (name: string) => {
        await page.getByRole("button", { name }).click();
      },
    ],
    [
      "a menu on a phone",
      PHONE,
      async (name: string) => {
        await page
          .getByRole("button", { name: "Notification actions" })
          .click();
        await page.getByRole("menuitem", { name }).click();
      },
    ],
  ])(
    "offers Mark all read and Delete all read in %s",
    async (_case, size, press) => {
      const sent = serve([
        newFriend("alice"),
        newFriend("bob", { read: true }),
      ]);

      await renderPage(size);

      await press("Mark all read");
      await press("Delete all read");

      await vi.waitFor(() => {
        expect(calls(sent)).toStrictEqual([
          "POST /api/notifications/read-all",
          "DELETE /api/notifications/read",
        ]);
      });
    }
  );
});
