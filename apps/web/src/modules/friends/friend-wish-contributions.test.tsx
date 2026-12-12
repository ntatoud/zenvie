import { describe, expect, it } from "vite-plus/test";
import { page } from "vite-plus/test/browser";

import { renderRoutes, requestsSent, stubApi } from "#/lib/test-utils.tsx";
import type { Answer } from "#/lib/test-utils.tsx";
import { FriendWishlist } from "#/modules/friends/friend-wishlist.tsx";
import {
  ALICE,
  friendWish,
  friendWishlist,
  ME,
  myReservation,
  reservation,
  signedInClient,
  WISHLIST_ID,
} from "#/modules/friends/test-utils.tsx";
import type { FriendWishJson } from "#/modules/friends/test-utils.tsx";

const TEAPOT_ID = "0196f0c4-0000-7000-8000-000000000b03";

const CAROL = {
  displayName: "Carol",
  id: "0196f0c4-0000-7000-8000-0000000000c0",
} as const;

const teapot = (
  overrides: Partial<NonNullable<FriendWishJson["reservation"]>> = {}
) =>
  friendWish({
    id: TEAPOT_ID,
    reservation: reservation({ openToSharing: true, ...overrides }),
    title: "A teapot",
  });

const mine = {
  amount: 1500,
  comment: "I'll bring the card",
  contributor: ME,
  isMine: true,
};

const carols = {
  amount: null,
  comment: "Count me in",
  contributor: CAROL,
  isMine: false,
};

const serve = (
  wishlists: readonly (readonly FriendWishJson[])[],
  answer: Answer
) => {
  let changes = 0;

  return stubApi(({ method }) => {
    if (method !== "GET") {
      changes += 1;

      return answer;
    }

    const wishes = wishlists[Math.min(changes, wishlists.length - 1)] ?? [];

    return { body: friendWishlist({ wishes }), status: 200 };
  });
};

const renderWishlist = async (contributions = true) =>
  await renderRoutes(
    {
      "/": () => (
        <FriendWishlist handle={ALICE.handle} wishlistId={WISHLIST_ID} />
      ),
    },
    {
      client: signedInClient(),
      featureFlags: { contributions },
      toasts: true,
    }
  );

const openDetail = async (title: string) => {
  await page
    .getByRole("article", { name: title })
    .getByRole("button", { exact: true, name: title })
    .click();
};

const detail = (title: string) => page.getByRole("dialog", { name: title });

const detailAction = (name: string) =>
  page.getByRole("dialog").getByRole("button", { exact: true, name });

describe("contributing to a Friend's Reservation", () => {
  it("says a Reservation is open to sharing and lists its Contributions", async () => {
    serve([[teapot({ contributions: [carols] })]], { status: 500 });

    await renderWishlist();
    await openDetail("A teapot");

    const box = detail("A teapot");
    await expect.element(box.getByText("Open to sharing")).toBeVisible();
    await expect.element(box.getByText("Carol")).toBeVisible();
    await expect.element(box.getByText("Count me in")).toBeVisible();
    await expect.element(detailAction("Contribute")).toBeVisible();
  });

  it("adds my Contribution with its amount and comment, shown at once", async () => {
    const sent = serve([[teapot()], [teapot({ contributions: [mine] })]], {
      body: {
        amount: 1500,
        comment: "I'll bring the card",
        wishId: TEAPOT_ID,
      },
      status: 201,
    });

    await renderWishlist();
    await openDetail("A teapot");
    await detailAction("Contribute").click();

    const dialog = page.getByRole("dialog", {
      name: "Contribute to A teapot",
    });

    await dialog.getByLabelText("Amount in EUR (optional)").fill("15");
    await dialog
      .getByLabelText("Comment (optional)")
      .fill("I'll bring the card");
    await dialog.getByRole("button", { name: "Contribute" }).click();

    await expect
      .element(page.getByText("You're contributing to this Wish."))
      .toBeVisible();
    await expect.element(detailAction("Edit contribution")).toBeVisible();
    await expect
      .element(detail("A teapot").getByText("I'll bring the card"))
      .toBeVisible();

    const [request] = await requestsSent(sent, 1);
    expect(request).toStrictEqual({
      body: { amount: 1500, comment: "I'll bring the card" },
      method: "POST",
      path: `/api/wishes/${TEAPOT_ID}/contribution`,
    });
  });

  it("offers no Contribute once closed, but lets me withdraw mine", async () => {
    const sent = serve(
      [
        [teapot({ contributions: [mine], openToSharing: false })],
        [teapot({ openToSharing: false })],
      ],
      { status: 204 }
    );

    await renderWishlist();
    await openDetail("A teapot");

    await expect.element(detailAction("Contribute")).not.toBeInTheDocument();
    await detailAction("Withdraw contribution").click();

    await expect
      .element(page.getByText("Contribution withdrawn."))
      .toBeVisible();
    await expect
      .element(detailAction("Withdraw contribution"))
      .not.toBeInTheDocument();

    const [request] = await requestsSent(sent, 1);
    expect(request).toStrictEqual({
      method: "DELETE",
      path: `/api/wishes/${TEAPOT_ID}/contribution`,
    });
  });

  it("lets the reserver open their Reservation to sharing", async () => {
    const kite = friendWish({ reservation: myReservation(), title: "A kite" });

    const sent = serve([[kite]], {
      body: { openToSharing: true },
      status: 200,
    });

    await renderWishlist();
    await openDetail("A kite");

    const sharing = detail("A kite").getByRole("switch", {
      name: "Open to sharing",
    });

    await expect.element(sharing).not.toBeChecked();
    await sharing.click();

    await expect.element(sharing).toBeChecked();
    const [request] = await requestsSent(sent, 1);
    expect(request).toStrictEqual({
      body: { openToSharing: true },
      method: "PUT",
      path: `/api/wishes/${kite.id}/reservation/sharing`,
    });
  });

  it("reserves a Wish open to sharing from the start", async () => {
    const lamp = friendWish();

    const sent = serve([[lamp]], {
      body: { comment: null, openToSharing: true, wishId: lamp.id },
      status: 201,
    });

    await renderWishlist();
    await page
      .getByRole("article", { name: "A lamp" })
      .getByRole("button", { name: "Reserve" })
      .click();

    const dialog = page.getByRole("dialog", { name: "Reserve A lamp" });
    await dialog.getByRole("switch", { name: "Open to sharing" }).click();
    await dialog.getByRole("button", { name: "Reserve" }).click();

    const [request] = await requestsSent(sent, 1);
    expect(request?.body).toStrictEqual({
      comment: null,
      openToSharing: true,
    });
  });

  it("shows nothing of sharing while the Contributions flag is off", async () => {
    serve([[teapot({ contributions: [carols] })]], { status: 500 });

    await renderWishlist(false);
    await openDetail("A teapot");

    await expect
      .element(detail("A teapot").getByText("Reserved by Bob"))
      .toBeVisible();
    await expect
      .element(detail("A teapot").getByText("Open to sharing"))
      .not.toBeInTheDocument();
    await expect.element(detailAction("Contribute")).not.toBeInTheDocument();
  });
});
