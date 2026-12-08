import { QueryClient } from "@tanstack/react-query";
import { describe, expect, it, onTestFinished } from "vite-plus/test";
import { page } from "vite-plus/test/browser";
import { cleanup } from "vitest-browser-react";

import type { FriendWishlistList } from "@zenvie/contracts/wishlists/friend-wishlist";

import { closeLocalCopy, openLocalCopy } from "#/lib/local-database.ts";
import { newDevice, renderRoutes, stubApi } from "#/lib/test-utils.tsx";
import type { Answer } from "#/lib/test-utils.tsx";
import { FriendWishlist } from "#/modules/friends/friend-wishlist.tsx";
import { FriendWishlists } from "#/modules/friends/friend-wishlists.tsx";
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

const serve = (initial: { opened: Answer; wishlists: Answer }) => {
  const api = { ...initial };

  stubApi(({ method, path }) => {
    if (method !== "GET") {
      return { status: 204 };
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

const openWishlist = async (device: string) => {
  await openOn(device, () => (
    <FriendWishlist handle={ALICE.handle} wishlistId={WISHLIST_ID} />
  ));
};

const openWishlists = async (device: string) =>
  await openOn(device, () => <FriendWishlists handle={ALICE.handle} />);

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
