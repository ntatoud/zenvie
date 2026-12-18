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
      body: {
        comment: null,
        openToSharing: true,
        purchasePrice: null,
        wishId: lamp.id,
      },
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

  it("reserves a Wish with its Purchase price, shown at once with what is left", async () => {
    const lamp = friendWish({ price: 9900 });

    const sent = serve([[lamp]], {
      body: {
        comment: null,
        openToSharing: false,
        purchasePrice: 12_050,
        wishId: lamp.id,
      },
      status: 201,
    });

    await renderWishlist();
    await page
      .getByRole("article", { name: "A lamp" })
      .getByRole("button", { name: "Reserve" })
      .click();

    const dialog = page.getByRole("dialog", { name: "Reserve A lamp" });
    const price = dialog.getByLabelText("Purchase price in EUR (optional)");

    await expect.element(price).toHaveValue("");
    await price.fill("120,50");
    await dialog.getByRole("button", { name: "Reserve" }).click();
    await openDetail("A lamp");

    await expect
      .element(detail("A lamp").getByText("Left for you to cover"))
      .toBeVisible();
    await expect.element(breakdown("A lamp").price).toBeVisible();
    await expect
      .poll(() => breakdown("A lamp").text("€120.50").elements())
      .toHaveLength(2);

    const [request] = await requestsSent(sent, 1);
    expect(request?.body).toStrictEqual({
      comment: null,
      purchasePrice: 12_050,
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

const breakdown = (title: string) => {
  const box = detail(title);

  return {
    left: (name: string) => box.getByText(`Left for ${name} to cover`),
    price: box.getByText("Purchase price", { exact: true }),
    text: (text: string) => box.getByText(text, { exact: true }),
  };
};

describe("a Purchase price, and what is left to cover", () => {
  it("shows a Friend the Purchase price, each amount and what is left for the reserver", async () => {
    serve(
      [[teapot({ contributions: [carols, mine], purchasePrice: 10_000 })]],
      { status: 500 }
    );

    await renderWishlist();
    await openDetail("A teapot");

    const seen = breakdown("A teapot");
    await expect.element(seen.price).toBeVisible();
    await expect.element(seen.text("€100.00")).toBeVisible();
    await expect.element(seen.text("€15.00")).toBeVisible();
    await expect.element(seen.left("Bob")).toBeVisible();
    await expect.element(seen.text("€85.00")).toBeVisible();
  });

  it("shows no total without a Purchase price, even when the Wish has a price", async () => {
    serve(
      [
        [
          {
            ...teapot({ contributions: [mine] }),
            price: 9000,
          },
        ],
      ],
      { status: 500 }
    );

    await renderWishlist();
    await openDetail("A teapot");

    const seen = breakdown("A teapot");
    await expect.element(seen.text("€15.00")).toBeVisible();
    await expect.element(seen.price).not.toBeInTheDocument();
    await expect.element(seen.left("Bob")).not.toBeInTheDocument();
  });

  it("shows nothing left, never a negative amount, below the amounts given", async () => {
    serve([[teapot({ contributions: [mine], purchasePrice: 1000 })]], {
      status: 500,
    });

    await renderWishlist();
    await openDetail("A teapot");

    const seen = breakdown("A teapot");
    await expect.element(seen.left("Bob")).toBeVisible();
    await expect.element(seen.text("€0.00")).toBeVisible();
  });

  it("lets the reserver set it, and shows what is left for them at once", async () => {
    const kite = friendWish({
      reservation: myReservation({
        contributions: [{ ...carols, amount: 2000 }],
        openToSharing: true,
      }),
      title: "A kite",
    });

    const sent = serve([[kite]], {
      body: { purchasePrice: 12_000 },
      status: 200,
    });

    await renderWishlist();
    await openDetail("A kite");
    await detailAction("Set purchase price").click();

    const dialog = page.getByRole("dialog", {
      name: "Purchase price of A kite",
    });

    await dialog.getByLabelText("Purchase price in EUR (optional)").fill("120");
    await dialog.getByRole("button", { name: "Save" }).click();

    await expect
      .element(detail("A kite").getByText("Left for you to cover"))
      .toBeVisible();
    await expect.element(breakdown("A kite").text("€100.00")).toBeVisible();
    await expect.element(detailAction("Change purchase price")).toBeVisible();

    const [request] = await requestsSent(sent, 1);
    expect(request).toStrictEqual({
      body: { purchasePrice: 12_000 },
      method: "PUT",
      path: `/api/wishes/${kite.id}/reservation/purchase-price`,
    });
  });

  it("lets the reserver clear it with a blank price", async () => {
    const kite = friendWish({
      reservation: myReservation({ openToSharing: true, purchasePrice: 5000 }),
      title: "A kite",
    });

    const sent = serve([[kite]], {
      body: { purchasePrice: null },
      status: 200,
    });

    await renderWishlist();
    await openDetail("A kite");
    await detailAction("Change purchase price").click();
    await page.getByLabelText("Purchase price in EUR (optional)").clear();
    await page.getByRole("button", { name: "Save" }).click();

    await expect.element(detailAction("Set purchase price")).toBeVisible();

    const [request] = await requestsSent(sent, 1);
    expect(request?.body).toStrictEqual({ purchasePrice: null });
  });

  it("offers no Purchase price to another Friend, and refuses a Contribution above what is left", async () => {
    const sent = serve(
      [[teapot({ contributions: [carols], purchasePrice: 3000 })]],
      { status: 500 }
    );

    await renderWishlist();
    await openDetail("A teapot");

    await expect
      .element(detailAction("Set purchase price"))
      .not.toBeInTheDocument();
    await detailAction("Contribute").click();

    const dialog = page.getByRole("dialog", {
      name: "Contribute to A teapot",
    });

    await dialog.getByLabelText("Amount in EUR (optional)").fill("31");
    await dialog.getByRole("button", { name: "Contribute" }).click();

    await expect
      .element(
        dialog.getByText(
          "Enter an amount no higher than what is left to cover."
        )
      )
      .toBeVisible();
    expect(sent).toStrictEqual([]);
  });
});
