import { describe, expect, it } from "vite-plus/test";
import { page } from "vite-plus/test/browser";

import { renderRoutes, stubApi } from "#/lib/test-utils.tsx";
import type { ErrorBody, SentRequest } from "#/lib/test-utils.tsx";
import { FriendWishlist } from "#/modules/friends/friend-wishlist.tsx";
import {
  ALICE,
  friendWish,
  friendWishlist,
  myReservation,
  reservation,
  WISHLIST_ID,
} from "#/modules/friends/test-utils.tsx";
import type { FriendWishlistJson } from "#/modules/friends/test-utils.tsx";

const headphones = friendWish({
  note: "Black, over-ear",
  price: 24_999,
  title: "Headphones",
  url: "https://www.example.com/headphones",
});

const teapot = friendWish({
  id: "0196f0c4-0000-7000-8000-000000000b02",
  reservation: reservation({ comment: "Split with Carol" }),
  title: "Teapot",
});

const novel = friendWish({
  id: "0196f0c4-0000-7000-8000-000000000b03",
  reservation: myReservation(),
  title: "A novel",
});

const serve = (
  body: FriendWishlistJson | ErrorBody,
  status = 200,
  reads?: SentRequest[]
) => stubApi(() => ({ body, status }), { reads });

const renderWishlist = async (wishlistId = WISHLIST_ID) =>
  await renderRoutes({
    "/": () => <FriendWishlist handle={ALICE.handle} wishlistId={wishlistId} />,
  });

describe("a Friend's Wishlist, its Wishes", () => {
  it("titles the page with the Wishlist's name, whose it is under it", async () => {
    serve(friendWishlist({ wishes: [headphones] }));

    await renderWishlist();

    await expect
      .element(page.getByRole("heading", { level: 1 }))
      .toHaveTextContent("Birthday");
    await expect
      .element(page.getByText("Alice's Wishlist (@alice)"))
      .toBeVisible();
  });

  it("links back to the Friend's Wishlists", async () => {
    serve(friendWishlist({ wishes: [headphones] }));

    await renderWishlist();

    await expect
      .element(page.getByRole("link", { name: "Alice's Wishlists" }))
      .toHaveAttribute("href", "/friends/alice");
  });

  it("has no Friend menu: its Circles would read as the Wishlist's", async () => {
    serve(friendWishlist({ wishes: [headphones] }));

    await renderWishlist();

    await expect
      .element(page.getByRole("heading", { level: 1 }))
      .toHaveTextContent("Birthday");
    await expect
      .element(page.getByRole("button", { name: "Actions for Alice" }))
      .not.toBeInTheDocument();
  });

  it("shows available and reserved Wishes in their own section", async () => {
    serve(friendWishlist({ wishes: [headphones, teapot, novel] }));

    await renderWishlist();

    const available = page.getByRole("region", { name: "Still available" });
    const reserved = page.getByRole("region", { name: "Already reserved" });

    // Each card in full: title, note, price, link; then who reserved it, and
    // what the caller may do with it.
    await expect
      .element(available.getByRole("article", { name: "Headphones" }))
      .toHaveTextContent("HeadphonesBlack, over-ear€249.99example.comReserve");
    await expect
      .element(available.getByRole("link", { name: "example.com" }))
      .toHaveAttribute("href", headphones.url);
    await expect
      .element(reserved.getByRole("article", { name: "Teapot" }))
      .toHaveTextContent("TeapotSplit with CarolReserved by Bob");
    await expect
      .element(reserved.getByRole("article", { name: "A novel" }))
      .toHaveTextContent("A novelYour ReservationReserved by you");
  });

  it("says so when nothing is reserved yet", async () => {
    serve(friendWishlist({ wishes: [headphones] }));

    await renderWishlist();

    await expect
      .element(page.getByRole("region", { name: "Already reserved" }))
      .toHaveTextContent("Already reservedNothing is reserved yet.");
  });
});

describe("a Friend's Wishlist, its Audience", () => {
  it("notes it is not shared with all of the Friend's Friends, naming nobody else", async () => {
    serve(
      friendWishlist({ sharedWithAllFriends: false, wishes: [headphones] })
    );

    await renderWishlist();

    await expect
      .element(page.getByText("Not shared with all of Alice's Friends"))
      .toBeVisible();
  });

  it("says nothing of its Audience when it is shared with all Friends", async () => {
    serve(friendWishlist({ wishes: [headphones] }));

    await renderWishlist();

    await expect.element(page.getByText("Headphones")).toBeVisible();
    await expect
      .element(page.getByText(/Not shared with all/u))
      .not.toBeInTheDocument();
  });
});

describe("a Friend's Wishlist, when there is nothing to show", () => {
  it("says so when the Wishlist has no Wish", async () => {
    serve(friendWishlist());

    await renderWishlist();

    await expect
      .element(page.getByText("Alice has not added a Wish yet."))
      .toBeVisible();
  });

  it("shows the not-found state for a FriendNotFound 404, the server's one answer to every Wishlist out of reach", async () => {
    const reads: SentRequest[] = [];
    serve({ _tag: "FriendNotFound" }, 404, reads);

    await renderWishlist();

    await expect.element(page.getByText("No Friend here")).toBeVisible();
    await expect
      .element(page.getByRole("button", { name: "Try again" }))
      .not.toBeInTheDocument();
    await expect
      .element(page.getByRole("link", { name: "Back to Friends" }))
      .toHaveAttribute("href", "/friends");
    // A 404 is not tried again.
    expect(reads).toHaveLength(1);
  });

  it("tells the same when the Wishlist id in the URL is malformed, without asking the API", async () => {
    const reads: SentRequest[] = [];
    serve(friendWishlist(), 200, reads);

    await renderWishlist("abc");

    await expect.element(page.getByText("No Friend here")).toBeVisible();
    expect(reads).toHaveLength(0);
  });

  it("offers to try again when the load fails", async () => {
    serve({ message: "boom" }, 500);

    await renderWishlist();

    await expect
      .element(page.getByText("Could not load this Wishlist."))
      .toBeVisible();
    await expect
      .element(page.getByRole("button", { name: "Try again" }))
      .toBeVisible();
  });
});
