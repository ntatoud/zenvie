import { QueryClient } from "@tanstack/react-query";
import { Deferred, Effect } from "effect";
import { describe, expect, it, onTestFinished, vi } from "vite-plus/test";
import { page } from "vite-plus/test/browser";

import type { Notification } from "@zenvie/contracts/notifications/notification";

import { api } from "#/lib/api.ts";
import {
  calls,
  renderRoutes,
  requestsSent,
  stubApi,
} from "#/lib/test-utils.tsx";
import type { SentRequest } from "#/lib/test-utils.tsx";
import { NotificationsBell } from "#/modules/notifications/notifications-bell.tsx";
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

const renderPage = async (
  { width, height } = DESKTOP,
  client?: QueryClient
) => {
  await page.viewport(width, height);

  return await renderRoutes(
    {
      "/friends": () => <h1>Friends page</h1>,
      "/friends/$handle": () => (
        <>
          <NotificationsBell />
          <h1>Friend page</h1>
        </>
      ),
      "/friends/$handle/$wishlistId": () => <h1>Wishlist page</h1>,
      "/notifications": () => (
        <>
          <NotificationsBell />
          <NotificationsPage />
        </>
      ),
      "/reserved": () => <h1>Reserved page</h1>,
    },
    { at: "/notifications", client, toasts: true }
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

  it("words each Contribution Notification in the reader's Language", async () => {
    serve([
      {
        ...unread(1),
        contributorName: "Carol",
        kind: "contribution-added",
        ownerName: "Alice",
        wishTitle: "Lego",
      },
      {
        ...unread(2),
        contributorName: "Carol",
        kind: "contribution-withdrawn",
        ownerName: "Alice",
        wishTitle: "Kite",
      },
      {
        ...unread(3),
        kind: "contribution-cancelled",
        ownerName: "Alice",
        reserverName: "Bob",
        wishTitle: "Mug",
      },
      {
        ...unread(4),
        contributed: true,
        kind: "wish-changed",
        ownerName: "Alice",
        wishTitle: "Puzzle",
      },
      {
        ...unread(5),
        contributed: true,
        friendName: "Chloe",
        kind: "friend-left",
      },
    ]);

    await renderPage();

    const texts = [
      "Carol contributes to Lego, which you reserved",
      "Carol withdrew from Kite, which you reserved",
      "Bob no longer reserves Mug for Alice; your Contribution ended",
      "Alice changed Puzzle, which you contribute to",
      "Chloe left Zenvie; your Contributions on their Wishlists ended",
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
      "/friends#friend-requests",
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
      href,
      inspect = async () => {}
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
      expect(router.state.location.href).toBe(href);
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

const serveHeld = (
  notifications: readonly NotificationJson[],
  { refuse = false }: { readonly refuse?: boolean } = {}
) => {
  const held = Effect.runSync(Deferred.make<undefined>());

  const answer = () => {
    Effect.runSync(Deferred.succeed(held, undefined));
  };

  const sent = stubApi(async ({ method }) => {
    if (method === "GET") {
      return { body: notifications, status: 200 };
    }

    await Effect.runPromise(Deferred.await(held));

    return refuse
      ? { body: { _tag: "NotificationNotFound" }, status: 404 }
      : { status: 204 };
  });

  onTestFinished(answer);

  return { answer, sent };
};

const bell = (name: string) =>
  page.getByRole("link", { exact: true, name: `Notifications${name}` });

const UPDATE_FAILED = "Could not update your Notifications.";

const markAllRead = async () => {
  await page.getByRole("button", { name: "Mark all read" }).click();
};

const deleteAllRead = async () => {
  await page.getByRole("button", { name: "Delete all read" }).click();
};

const deleteAlice = async () => {
  await item("@alice")
    .getByRole("button", { name: "Delete this Notification" })
    .click();
};

describe("a change to my Notifications shows at once", () => {
  it("counts one read before the server answers, once opened", async () => {
    const { answer, sent } = serveHeld([newFriend("alice"), newFriend("bob")]);
    await renderPage();
    await expect.element(bell(" 2 unread")).toBeVisible();

    await item("@alice").getByRole("link").click();

    await expect.element(bell(" 1 unread")).toBeVisible();
    await requestsSent(sent, 1);
    answer();
    await expect.element(bell(" 1 unread")).toBeVisible();
  });

  it("marks every one read before the server answers", async () => {
    const { sent } = serveHeld([newFriend("alice"), newFriend("bob")]);
    await renderPage();
    await expect.element(bell(" 2 unread")).toBeVisible();

    await markAllRead();

    await expect.element(bell("")).toBeVisible();
    await expect.element(page.getByText("Unread")).not.toBeInTheDocument();
    expect(calls(await requestsSent(sent, 1))).toStrictEqual([
      "POST /api/notifications/read-all",
    ]);
  });

  it("takes one off with its × before the server answers", async () => {
    const { sent } = serveHeld([newFriend("alice"), newFriend("bob")]);
    await renderPage();

    await deleteAlice();

    await expect.element(item("@alice")).not.toBeInTheDocument();
    await expect.element(item("@bob")).toBeVisible();
    await expect.element(bell(" 1 unread")).toBeVisible();
    await requestsSent(sent, 1);
  });

  it("takes every read one off before the server answers", async () => {
    const { sent } = serveHeld([
      newFriend("alice"),
      newFriend("bob", { read: true }),
    ]);

    await renderPage();
    await expect.element(item("@bob")).toBeVisible();

    await deleteAllRead();

    await expect.element(item("@bob")).not.toBeInTheDocument();
    await expect.element(item("@alice")).toBeVisible();
    await requestsSent(sent, 1);
  });
});

describe("a change to my Notifications the server confirmed", () => {
  it("stays when a list read the server answered before it lands after", async () => {
    const reads: SentRequest[] = [];
    const late = Effect.runSync(Deferred.make<undefined>());
    const readAgain = Effect.runSync(Deferred.make<undefined>());
    onTestFinished(() => {
      Effect.runSync(Deferred.succeed(late, undefined));
    });
    const opening = { firstRead: -1, read: false };
    stubApi(
      async ({ method }) => {
        if (method !== "GET") {
          opening.read = true;

          return { status: 204 };
        }

        if (reads.length - 1 === opening.firstRead) {
          await Effect.runPromise(Deferred.await(late));

          return { body: [newFriend("alice")], status: 200 };
        }

        if (opening.firstRead >= 0) {
          Effect.runSync(Deferred.succeed(readAgain, undefined));
        }

        return {
          body: [newFriend("alice", { read: opening.read })],
          status: 200,
        };
      },
      { reads }
    );
    await renderPage();
    await expect.element(bell(" 1 unread")).toBeVisible();

    opening.firstRead = reads.length;
    await item("@alice").getByRole("link").click();
    await expect.element(bell("")).toBeVisible();
    await Effect.runPromise(Deferred.await(readAgain));
    Effect.runSync(Deferred.succeed(late, undefined));

    await expect(
      expect.element(bell(" 1 unread"), { timeout: 500 }).toBeVisible()
    ).rejects.toThrow(/Cannot find element|resolve in time/u);
  });

  it("keeps one Delete all read skipped, its reading still unconfirmed", async () => {
    const opening = Effect.runSync(Deferred.make<undefined>());
    onTestFinished(() => {
      Effect.runSync(Deferred.succeed(opening, undefined));
    });
    let kept = [newFriend("alice"), newFriend("bob", { read: true })];
    stubApi(async ({ method, path }) => {
      if (method === "GET") {
        return { body: kept, status: 200 };
      }

      if (path === "/api/notifications/read") {
        kept = kept.filter(({ read }) => !read);

        return { status: 204 };
      }

      await Effect.runPromise(Deferred.await(opening));

      return { body: { _tag: "NotificationNotFound" }, status: 404 };
    });
    const router = await renderPage();
    await item("@alice").getByRole("link").click();
    await expect.element(bell("")).toBeVisible();
    router.history.back();

    await deleteAllRead();

    await expect.element(item("@bob")).not.toBeInTheDocument();
    Effect.runSync(Deferred.succeed(opening, undefined));
    await expect.element(page.getByText(UPDATE_FAILED)).toBeVisible();
    await expect
      .element(item("@alice").getByText("Unread"))
      .toBeInTheDocument();
  });

  it("stays deleted when the list read after it fails", async () => {
    let failing = false;
    stubApi(({ method }) => {
      if (method !== "GET") {
        failing = true;

        return { status: 204 };
      }

      return failing
        ? { status: 500 }
        : { body: [newFriend("alice"), newFriend("bob")], status: 200 };
    });
    await renderPage();

    await deleteAlice();

    await expect
      .element(page.getByText("Could not refresh your Notifications."))
      .toBeVisible();
    await expect(
      expect.element(item("@alice"), { timeout: 500 }).toBeVisible()
    ).rejects.toThrow(/Cannot find element|resolve in time/u);
  });

  it("stays deleted when a read started before it lands, then the read after it fails", async () => {
    const client = new QueryClient({
      defaultOptions: { queries: { retryDelay: 0 } },
    });

    const removing = Effect.runSync(Deferred.make<undefined>());
    onTestFinished(() => {
      Effect.runSync(Deferred.succeed(removing, undefined));
    });
    const server = { failing: false };

    const sent = stubApi(async ({ method }) => {
      if (method === "GET") {
        return server.failing
          ? { status: 500 }
          : { body: [newFriend("alice"), newFriend("bob")], status: 200 };
      }

      await Effect.runPromise(Deferred.await(removing));
      server.failing = true;

      return { status: 204 };
    });

    await renderPage(DESKTOP, client);
    await deleteAlice();
    await requestsSent(sent, 1);

    await client.refetchQueries({ queryKey: api.notifications.list.key() });
    Effect.runSync(Deferred.succeed(removing, undefined));

    await expect
      .element(page.getByText("Could not refresh your Notifications."))
      .toBeVisible();
    await expect(
      expect.element(item("@alice"), { timeout: 500 }).toBeVisible()
    ).rejects.toThrow(/Cannot find element|resolve in time/u);
  });

  it("keeps one Delete all read skipped, its reading unconfirmed, when the read after fails", async () => {
    const opening = Effect.runSync(Deferred.make<undefined>());
    onTestFinished(() => {
      Effect.runSync(Deferred.succeed(opening, undefined));
    });
    const server = { failing: false };
    stubApi(async ({ method, path }) => {
      if (method === "GET") {
        return server.failing
          ? { status: 500 }
          : {
              body: [newFriend("alice"), newFriend("bob", { read: true })],
              status: 200,
            };
      }

      if (path === "/api/notifications/read") {
        server.failing = true;

        return { status: 204 };
      }

      await Effect.runPromise(Deferred.await(opening));

      return { status: 204 };
    });
    const router = await renderPage();
    await item("@alice").getByRole("link").click();
    await expect.element(bell("")).toBeVisible();
    router.history.back();

    await deleteAllRead();

    await expect
      .element(page.getByText("Could not refresh your Notifications."))
      .toBeVisible();
    await expect.element(item("@bob")).not.toBeInTheDocument();
    Effect.runSync(Deferred.succeed(opening, undefined));

    await expect(
      expect.element(item("@alice"), { timeout: 1000 }).not.toBeInTheDocument()
    ).rejects.toThrow(/to contain element|resolve in time/u);
  });
});

describe("a change to my Notifications the server refuses is undone, and says why", () => {
  it("counts one opened as unread again", async () => {
    const { answer } = serveHeld([newFriend("alice")], { refuse: true });
    await renderPage();

    await item("@alice").getByRole("link").click();
    await expect.element(bell("")).toBeVisible();

    answer();

    await expect.element(page.getByText(UPDATE_FAILED)).toBeVisible();
    await expect.element(bell(" 1 unread")).toBeVisible();
  });

  it("marks them unread again after Mark all read", async () => {
    const { answer } = serveHeld([newFriend("alice"), newFriend("bob")], {
      refuse: true,
    });

    await renderPage();
    await markAllRead();
    await expect.element(bell("")).toBeVisible();

    answer();

    await expect.element(page.getByText(UPDATE_FAILED)).toBeVisible();
    await expect.element(bell(" 2 unread")).toBeVisible();
    await expect
      .element(item("@alice").getByText("Unread"))
      .toBeInTheDocument();
  });

  it("brings one deleted with its × back", async () => {
    const { answer } = serveHeld([newFriend("alice")], { refuse: true });
    await renderPage();
    await deleteAlice();
    await expect.element(item("@alice")).not.toBeInTheDocument();

    answer();

    await expect.element(page.getByText(UPDATE_FAILED)).toBeVisible();
    await expect.element(item("@alice")).toBeVisible();
  });

  it("brings the read ones back after Delete all read", async () => {
    const { answer } = serveHeld([newFriend("bob", { read: true })], {
      refuse: true,
    });

    await renderPage();
    await deleteAllRead();
    await expect.element(item("@bob")).not.toBeInTheDocument();

    answer();

    await expect.element(page.getByText(UPDATE_FAILED)).toBeVisible();
    await expect.element(item("@bob")).toBeVisible();
  });
});
