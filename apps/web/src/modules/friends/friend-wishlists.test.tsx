import { describe, expect, it, vi } from "vite-plus/test";
import { page } from "vite-plus/test/browser";

import type { FriendWishlistList } from "@zenvie/contracts/wishlists/friend-wishlist";

import { renderRoutes, stubApi } from "#/lib/test-utils.tsx";
import type { ErrorBody } from "#/lib/test-utils.tsx";
import { FriendWishlists } from "#/modules/friends/friend-wishlists.tsx";
import { ALICE } from "#/modules/friends/test-utils.tsx";

vi.setConfig({ testTimeout: 15_000 });

type Summary = (typeof FriendWishlistList.Encoded)["wishlists"][number];

const summary = (overrides: Partial<Summary> = {}): Summary => ({
  currency: "EUR",
  eventDate: null,
  id: "0196f0c4-0000-7000-8000-00000000000b",
  isPast: false,
  name: "Books",
  sharedWithAllFriends: true,
  wishCount: 0,
  ...overrides,
});

const christmas = summary({
  eventDate: "2026-12-25",
  id: "0196f0c4-0000-7000-8000-00000000000a",
  name: "Christmas",
  wishCount: 1,
});

const books = summary();

const housewarming = summary({
  eventDate: "2026-03-14",
  id: "0196f0c4-0000-7000-8000-00000000000c",
  isPast: true,
  name: "Housewarming",
  wishCount: 4,
});

/** Answers every request with `body` and `status`. */
const serve = (
  body: typeof FriendWishlistList.Encoded | ErrorBody,
  status = 200
) => stubApi(() => ({ body, status }));

const renderWishlists = async () =>
  await renderRoutes({ "/": () => <FriendWishlists handle={ALICE.handle} /> });

/** The Profile picture in the page's header, or null for none. */
const headerPicture = () =>
  page
    .getByRole("heading", { level: 1 })
    .element()
    .closest("header")
    ?.querySelector('img[src^="/api/"]') ?? null;

describe("a Friend's Wishlists", () => {
  it("shows the Friend's Profile picture in the header", async () => {
    serve({ owner: { ...ALICE, pictureHash: "0123abcd" }, wishlists: [books] });

    await renderWishlists();

    await expect.element(page.getByRole("heading", { level: 1 })).toBeVisible();
    expect(headerPicture()).toHaveAttribute(
      "src",
      `/api/users/${ALICE.id}/picture/0123abcd`
    );
  });

  it("shows the Friend's generated picture in the header without a Profile picture", async () => {
    serve({ owner: ALICE, wishlists: [books] });

    await renderWishlists();

    await expect.element(page.getByRole("heading", { level: 1 })).toBeVisible();
    expect(headerPicture()).toBeNull();
  });

  it("titles the page with the Friend's name, their Handle under it", async () => {
    serve({ owner: ALICE, wishlists: [books] });

    await renderWishlists();

    await expect
      .element(page.getByRole("heading", { level: 1 }))
      .toHaveTextContent("Alice");
    await expect.element(page.getByText("@alice")).toBeVisible();
  });

  it("links back to the Friends", async () => {
    serve({ owner: ALICE, wishlists: [books] });

    await renderWishlists();

    await expect
      .element(page.getByRole("link", { name: "Back to Friends" }))
      .toHaveAttribute("href", "/friends");
  });

  it("lists them in the server's order, each with its date, past mark and Wish count, each opening it", async () => {
    serve({ owner: ALICE, wishlists: [christmas, books, housewarming] });

    await renderWishlists();

    const list = page.getByRole("list", { name: "Alice's Wishlists" });

    await expect.element(list).toBeVisible();
    expect(
      list
        .getByRole("listitem")
        .elements()
        .map((item) => item.textContent)
    ).toStrictEqual([
      "ChristmasDec 25, 20261 Wish",
      "BooksNo Wish yet",
      "HousewarmingMar 14, 2026Past4 Wishes",
    ]);
    await expect
      .element(list.getByRole("link", { name: /Christmas/u }))
      .toHaveAttribute("href", `/friends/alice/${christmas.id}`);
    await expect
      .element(list.getByRole("link", { name: /Housewarming/u }))
      .toHaveAttribute("href", `/friends/alice/${housewarming.id}`);
  });

  it("notes on a Wishlist's card when it is not shared with all of the Friend's Friends", async () => {
    serve({
      owner: ALICE,
      wishlists: [christmas, { ...books, sharedWithAllFriends: false }],
    });

    await renderWishlists();

    const list = page.getByRole("list", { name: "Alice's Wishlists" });

    await expect
      .element(list.getByRole("link", { name: /Books/u }))
      .toHaveTextContent(
        "BooksNo Wish yetNot shared with all of Alice's Friends"
      );
    await expect
      .element(list.getByRole("link", { name: /Christmas/u }))
      .not.toHaveTextContent("Not shared with all");
  });

  it("keeps Remove Friend in reach", async () => {
    serve({ owner: ALICE, wishlists: [books] });

    await renderWishlists();

    await page.getByRole("button", { name: "Actions for Alice" }).click();

    await expect
      .element(page.getByRole("menuitem", { name: "Remove Friend" }))
      .toBeVisible();
  });
});

describe("a Friend's Wishlists, when there is nothing to show", () => {
  it("says the Friend has no Wishlist to show, with no error", async () => {
    serve({ owner: ALICE, wishlists: [] });

    await renderWishlists();

    await expect
      .element(page.getByRole("heading", { level: 1 }))
      .toHaveTextContent("Alice");
    await expect.element(page.getByText("No Wishlist to show")).toBeVisible();
    await expect
      .element(page.getByText("Alice has no Wishlist to show you."))
      .toBeVisible();
    await expect.element(page.getByRole("alert")).not.toBeInTheDocument();
  });

  it("tells a User who is not a Friend that no Friend is here", async () => {
    serve({ _tag: "FriendNotFound" }, 404);

    await renderWishlists();

    await expect.element(page.getByText("No Friend here")).toBeVisible();
    await expect
      .element(page.getByRole("link", { name: "Back to Friends" }))
      .toHaveAttribute("href", "/friends");
    // A 404 is not tried again.
    expect(fetch).toHaveBeenCalledOnce();
  });

  it("offers to try again when the load fails", async () => {
    serve({ message: "boom" }, 500);

    await renderWishlists();

    await expect
      .element(page.getByText("Could not load these Wishlists."))
      .toBeVisible();
    await expect
      .element(page.getByRole("button", { name: "Try again" }))
      .toBeVisible();
  });
});
