import { QueryClient } from "@tanstack/react-query";
import { describe, expect, it, onTestFinished } from "vite-plus/test";
import { page } from "vite-plus/test/browser";
import { cleanup } from "vitest-browser-react";

import type { FriendWishlistList } from "@zenvie/contracts/wishlists/friend-wishlist";

import {
  closeLocalCopy,
  localPersistence,
  openLocalCopy,
} from "#/lib/local-database.ts";
import { newDevice, renderRoutes, stubApi } from "#/lib/test-utils.tsx";
import type { Answer } from "#/lib/test-utils.tsx";
import { FriendWishlist } from "#/modules/friends/friend-wishlist.tsx";
import { FriendWishlists } from "#/modules/friends/friend-wishlists.tsx";
import { FriendsList } from "#/modules/friends/friends-list.tsx";
import {
  ALICE,
  BOB,
  friendWish,
  friendWishlist,
  myReservation,
  WISHLIST_ID,
} from "#/modules/friends/test-utils.tsx";
import type { FriendWishlistJson } from "#/modules/friends/test-utils.tsx";

const ME = "0196f0c4-0000-7000-8000-0000000000e0";

const lamp = friendWish();

const novel = friendWish({
  id: "0196f0c4-0000-7000-8000-000000000b03",
  reservation: myReservation({ comment: "Split with Carol" }),
  title: "A novel",
});

const scarf = {
  ...friendWish({
    id: "0196f0c4-0000-7000-8000-000000000b04",
    title: "A scarf",
  }),
  addedBy: BOB,
  isMine: false,
};

const birthday = friendWishlist({
  secretWishes: [scarf],
  wishes: [lamp, novel],
});

const birthdaySummary = {
  currency: "EUR",
  eventDate: null,
  id: WISHLIST_ID,
  isPast: false,
  name: "Birthday",
  sharedWithAllFriends: true,
  wishCount: 2,
};

const NOT_A_FRIEND: Answer = { body: { _tag: "FriendNotFound" }, status: 404 };

const DOWN: Answer = { status: 503 };

const ALICE_HANDLE: string = ALICE.handle;

const serve = (initial: { opened: Answer; wishlists: Answer }) => {
  const api = {
    ...initial,
    handle: ALICE_HANDLE,
    reads: new Array<string>(),
    removed: false,
  };

  stubApi(({ method, path }) => {
    if (method !== "GET") {
      api.removed = true;

      return { status: 204 };
    }

    api.reads.push(path);

    if (path === "/api/friends") {
      return {
        body: api.removed
          ? []
          : [
              {
                ...ALICE,
                friendsSince: "2026-11-30T10:00:00.000Z",
                handle: api.handle,
              },
            ],
        status: 200,
      };
    }

    if (path.endsWith("/removal")) {
      return { body: { reservations: 0 }, status: 200 };
    }

    return path.endsWith(WISHLIST_ID) ? api.opened : api.wishlists;
  });

  return api;
};

type FriendWishlistsJson = typeof FriendWishlistList.Encoded;

const answering = (body: FriendWishlistJson | FriendWishlistsJson) =>
  ({ body, status: 200 }) satisfies Answer;

const openTabs: QueryClient[] = [];

const closeTabs = async () => {
  await cleanup();
  await Promise.all(openTabs.splice(0).map(closeLocalCopy));
};

const openOn = async (device: string, render: () => React.ReactNode) => {
  const client = new QueryClient({
    defaultOptions: { queries: { retryDelay: 0 } },
  });

  openTabs.push(client);
  onTestFinished(closeTabs);

  await openLocalCopy(client, ME, { name: device });

  return await renderRoutes(
    { "/": render, "/friends": () => <p>Friends page</p> },
    { client, toasts: true }
  );
};

const openWishlist = async (device: string, handle: string = ALICE.handle) => {
  await openOn(device, () => (
    <FriendWishlist handle={handle} wishlistId={WISHLIST_ID} />
  ));
};

const openWishlists = async (device: string, handle: string = ALICE.handle) =>
  await openOn(device, () => <FriendWishlists handle={handle} />);

const removeAlice = async () => {
  await page.getByRole("button", { name: "Actions for Alice" }).click();
  await page.getByRole("menuitem", { name: "Remove Friend" }).click();
  await page
    .getByRole("alertdialog")
    .getByRole("button", { name: "Remove" })
    .click();
};

const wishCard = (title: string) => page.getByRole("article", { name: title });

const birthdayLink = () => page.getByRole("link", { name: /Birthday/u });

const aliceWishlists = answering({
  owner: ALICE,
  wishlists: [birthdaySummary],
});

describe("a Friend's Wishlist, kept on the device", () => {
  it("opens again from the copy with the API down, with the Reservations and Secret Wishes the User could see", async () => {
    const api = serve({ opened: answering(birthday), wishlists: DOWN });
    const device = newDevice();
    await openWishlist(device);
    await expect.element(wishCard("A lamp")).toBeVisible();
    await closeTabs();
    api.opened = DOWN;

    await openWishlist(device);

    await expect.element(wishCard("A lamp")).toBeVisible();
    await expect
      .element(wishCard("A novel").getByText("Reserved by you"))
      .toBeVisible();
    await expect
      .element(wishCard("A scarf").getByText("Added by Bob"))
      .toBeVisible();
  });

  it("drops a Wish its Owner removed once it reads the Wishlist again", async () => {
    const api = serve({ opened: answering(birthday), wishlists: DOWN });
    const device = newDevice();
    await openWishlist(device);
    await expect.element(wishCard("A novel")).toBeVisible();
    await closeTabs();
    api.opened = answering(friendWishlist({ wishes: [lamp] }));

    await openWishlist(device);

    await expect.element(wishCard("A novel")).not.toBeInTheDocument();
    await expect.element(wishCard("A lamp")).toBeVisible();
  });

  it("drops a Wishlist the User lost access to once it reads it again", async () => {
    const api = serve({ opened: answering(birthday), wishlists: DOWN });
    const device = newDevice();
    await openWishlist(device);
    await expect.element(wishCard("A lamp")).toBeVisible();
    await closeTabs();
    api.opened = NOT_A_FRIEND;

    await openWishlist(device);

    await expect.element(page.getByText("No Friend here")).toBeVisible();
    expect(wishCard("A lamp").query()).toBeNull();
  });
});

describe("a Friend's Wishlists, kept on the device", () => {
  it("open again from the copy with the API down", async () => {
    const api = serve({ opened: DOWN, wishlists: aliceWishlists });
    const device = newDevice();
    await openWishlists(device);
    await expect.element(birthdayLink()).toBeVisible();
    await closeTabs();
    api.wishlists = DOWN;

    await openWishlists(device);

    await expect
      .element(page.getByRole("heading", { level: 1 }))
      .toHaveTextContent("Alice");
    await expect.element(birthdayLink()).toBeVisible();
  });

  it("drop a Wishlist the User lost access to once read again", async () => {
    const api = serve({ opened: DOWN, wishlists: aliceWishlists });
    const device = newDevice();
    await openWishlists(device);
    await expect.element(birthdayLink()).toBeVisible();
    await closeTabs();
    api.wishlists = answering({ owner: ALICE, wishlists: [] });

    await openWishlists(device);

    await expect.element(page.getByText("No Wishlist to show")).toBeVisible();
    expect(birthdayLink().query()).toBeNull();
  });

  it("show nothing of a Friend once removed, opened again in the same tab", async () => {
    const api = serve({ opened: DOWN, wishlists: aliceWishlists });
    const router = await openWishlists(newDevice());
    await expect.element(birthdayLink()).toBeVisible();
    await page.getByRole("button", { name: "Actions for Alice" }).click();
    await page.getByRole("menuitem", { name: "Remove Friend" }).click();
    api.wishlists = NOT_A_FRIEND;
    await page
      .getByRole("alertdialog")
      .getByRole("button", { name: "Remove" })
      .click();
    await expect.element(page.getByText("Friends page")).toBeVisible();
    api.wishlists = DOWN;

    await router.navigate({ to: "/" });

    await expect.element(page.getByText("No Friend here")).toBeVisible();
    expect(birthdayLink().query()).toBeNull();
  });
});

const OPENED_ID = `friend:${JSON.stringify(["alice", WISHLIST_ID])}`;

const LIST_ID = `friend:${JSON.stringify(["alice", null])}`;

const savedRows = async (collectionId: string) => {
  const rows = await localPersistence(
    openTabs[0] ?? new QueryClient()
  )?.adapter.loadSubset({ collectionId, kind: "eager" }, {});

  return rows?.length;
};

const OPENED_PATH = `/api/friends/alice/wishlists/${WISHLIST_ID}`;

const notShown = () =>
  page.getByText(/Could not load this Wishlist\.|No Friend here/u);

describe("a Friend removed in a later visit", () => {
  it.each([
    ["alice", "alice"],
    ["Alice", "alice"],
    ["ALICE", "alice"],
    ["alice", "alicia"],
  ])(
    "leaves none of the Wishlists opened as %s on the device, removed as %s, even offline",
    async (handle, current) => {
      const api = serve({
        opened: answering(birthday),
        wishlists: aliceWishlists,
      });

      const device = newDevice();
      await openWishlists(device, handle);
      await expect.element(birthdayLink()).toBeVisible();
      await closeTabs();
      await openWishlist(device, handle);
      await expect.element(wishCard("A lamp")).toBeVisible();
      expect(api.reads).toContain(OPENED_PATH);
      await closeTabs();
      api.handle = current;
      api.opened = NOT_A_FRIEND;
      api.wishlists = NOT_A_FRIEND;
      await openOn(device, () => <FriendsList />);
      await removeAlice();
      await expect
        .element(page.getByText("Alice is no longer your Friend.").first())
        .toBeVisible();
      await expect.poll(async () => await savedRows(OPENED_ID)).toBe(0);
      await expect.poll(async () => await savedRows(LIST_ID)).toBe(0);
      await closeTabs();
      api.opened = DOWN;
      api.wishlists = DOWN;

      await openWishlist(device, handle);

      await expect.element(notShown()).toBeVisible();
      expect(wishCard("A lamp").query()).toBeNull();
      await closeTabs();
      await openWishlists(device, handle);
      await expect
        .element(page.getByText(/Could not load|No Friend here/u))
        .toBeVisible();
      expect(birthdayLink().query()).toBeNull();
    }
  );
});

describe("a Handle that cannot name a User", () => {
  it.each([`alice/${WISHLIST_ID}`, "al", "al ice", "1alice", "ålice"])(
    "shows no Friend here for %s, without asking the API",
    async (handle) => {
      const api = serve({ opened: answering(birthday), wishlists: DOWN });
      const device = newDevice();

      await openWishlist(device, handle);
      await expect.element(page.getByText("No Friend here")).toBeVisible();
      await closeTabs();
      await openWishlists(device, handle);

      await expect.element(page.getByText("No Friend here")).toBeVisible();
      expect(api.reads).toStrictEqual([]);
    }
  );
});
