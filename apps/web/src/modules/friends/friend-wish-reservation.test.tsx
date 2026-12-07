import { describe, expect, it } from "vite-plus/test";
import { page, userEvent } from "vite-plus/test/browser";

import { renderRoutes, requestsSent, stubApi } from "#/lib/test-utils.tsx";
import type { Answer } from "#/lib/test-utils.tsx";
import { FriendWishlist } from "#/modules/friends/friend-wishlist.tsx";
import {
  ALICE,
  friendWish,
  friendWishlist,
  myReservation,
  reservation,
  WISHLIST_ID,
} from "#/modules/friends/test-utils.tsx";
import type { FriendWishJson } from "#/modules/friends/test-utils.tsx";

const lamp = friendWish();

const kite = friendWish({
  id: "0196f0c4-0000-7000-8000-000000000b02",
  reservation: myReservation({ comment: "Blue one" }),
  title: "A kite",
});

const teapot = friendWish({
  id: "0196f0c4-0000-7000-8000-000000000b03",
  reservation: reservation(),
  title: "A teapot",
});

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

const renderWishlist = async () =>
  await renderRoutes(
    {
      "/": () => (
        <FriendWishlist handle={ALICE.handle} wishlistId={WISHLIST_ID} />
      ),
    },
    { toasts: true }
  );

const card = (title: string) => page.getByRole("article", { name: title });

const openDetail = async (title: string) => {
  await card(title).getByRole("button", { exact: true, name: title }).click();
};

const detailAction = (name: string) =>
  page.getByRole("dialog").getByRole("button", { exact: true, name });

const tapped = (element: Element) => {
  const { height, left, top, width } = element.getBoundingClientRect();

  return document.elementFromPoint(left + width / 2, top + height / 2);
};

describe("what a Friend's Wishlist offers on a Wish", () => {
  it("offers Reserve on an available Wish, and says who reserved the others", async () => {
    serve([[lamp, kite, teapot]], { status: 500 });

    await renderWishlist();

    await expect
      .element(card("A lamp").getByRole("button", { name: "Reserve" }))
      .toBeVisible();
    await expect
      .element(card("A kite").getByText("Reserved by you"))
      .toBeVisible();
    await expect
      .element(card("A teapot").getByText("Reserved by Bob"))
      .toBeVisible();
    await expect
      .element(card("A teapot").getByRole("button", { name: "Reserve" }))
      .not.toBeInTheDocument();
  });

  it("offers in the detail of my Reservation to edit its comment or cancel it, and nothing on another's", async () => {
    serve([[kite, teapot]], { status: 500 });

    await renderWishlist();
    await openDetail("A kite");

    const detail = page.getByRole("dialog", { name: "A kite" });
    await expect.element(detail.getByText("Reserved by you")).toBeVisible();
    await expect.element(detail.getByText("Blue one")).toBeVisible();
    await expect.element(detailAction("Edit comment")).toBeVisible();
    await expect.element(detailAction("Cancel Reservation")).toBeVisible();

    await userEvent.keyboard("{Escape}");
    await expect.element(page.getByRole("dialog")).not.toBeInTheDocument();
    await openDetail("A teapot");

    await expect
      .element(page.getByRole("dialog", { name: "A teapot" }))
      .toBeVisible();
    await expect
      .element(detailAction("Cancel Reservation"))
      .not.toBeInTheDocument();
    await expect.element(detailAction("Reserve")).not.toBeInTheDocument();
  });

  it("tells me, and only me, that the Owner changed a Wish I reserved", async () => {
    const changedKite = friendWish({
      ...kite,
      reservation: myReservation({
        comment: "Blue one",
        updatedSinceReserved: true,
      }),
    });

    serve([[changedKite, teapot]], { status: 500 });

    await renderWishlist();

    await expect
      .element(card("A kite").getByText("Updated since you reserved it"))
      .toBeVisible();
    await expect
      .element(card("A teapot").getByText("Updated since you reserved it"))
      .not.toBeInTheDocument();
  });
});

describe("opening a Wish of a Friend's Wishlist", () => {
  it("opens a Wish's detail from a tap anywhere on its card, but on Reserve", async () => {
    const linked = { url: "https://example.com/item" };
    serve(
      [
        [
          { ...lamp, ...linked },
          { ...kite, ...linked },
          { ...teapot, ...linked },
        ],
      ],
      { status: 500 }
    );

    await renderWishlist();

    await expect
      .element(card("A teapot").getByText("Reserved by Bob"))
      .toBeVisible();

    const opener = (title: string) =>
      card(title).getByRole("button", { exact: true, name: title }).element();

    expect(
      tapped(card("A teapot").getByText("Reserved by Bob").element())
    ).toBe(opener("A teapot"));
    expect(tapped(card("A kite").getByText("Reserved by you").element())).toBe(
      opener("A kite")
    );
    expect(
      tapped(card("A lamp").getByRole("button", { name: "Reserve" }).element())
    ).toBe(card("A lamp").getByRole("button", { name: "Reserve" }).element());
  });
});

describe("reading a Wish of a Friend's Wishlist in full", () => {
  it("shows a long note in full, with the link, in the Wish's detail", async () => {
    const note = "Any colour but beige. ".repeat(20).trim();
    serve([[{ ...lamp, note, url: "https://example.com/item" }]], {
      status: 500,
    });

    await renderWishlist();
    await openDetail("A lamp");

    const detail = page.getByRole("dialog", { name: "A lamp" });
    await expect.element(detail.getByText(note)).toBeVisible();
    await expect
      .element(detail.getByRole("link", { name: "View on example.com" }))
      .toHaveAttribute("href", "https://example.com/item");
  });
});

describe("reserving a Wish of a Friend's Wishlist", () => {
  it("reserves with the comment typed in the dialog", async () => {
    const reservedLamp = friendWish({
      reservation: myReservation({ comment: "With Sam" }),
    });

    const sent = serve([[lamp], [reservedLamp]], {
      body: { comment: "With Sam", wishId: lamp.id },
      status: 201,
    });

    await renderWishlist();
    await card("A lamp").getByRole("button", { name: "Reserve" }).click();

    const dialog = page.getByRole("dialog", { name: "Reserve A lamp" });

    await dialog.getByLabelText("Comment (optional)").fill("  With Sam ");
    await dialog.getByRole("button", { name: "Reserve" }).click();

    await expect.element(page.getByText("Reserved.")).toBeVisible();
    await expect
      .element(page.getByRole("region", { name: "Already reserved" }))
      .toHaveTextContent("Already reservedA lampReserved by you");
    expect(sent).toStrictEqual([
      {
        body: { comment: "With Sam" },
        method: "POST",
        path: `/api/wishes/${lamp.id}/reservation`,
      },
    ]);
  });

  it("sends no comment when the field stays blank", async () => {
    const sent = serve([[lamp]], {
      body: { comment: null, wishId: lamp.id },
      status: 201,
    });

    await renderWishlist();
    await card("A lamp").getByRole("button", { name: "Reserve" }).click();
    await page
      .getByRole("dialog")
      .getByRole("button", { name: "Reserve" })
      .click();

    await expect.element(page.getByText("Reserved.")).toBeVisible();
    const [request] = await requestsSent(sent, 1);

    expect(request?.body).toStrictEqual({ comment: null });
  });
});

describe("reserving a Wish someone reserved first", () => {
  it("reloads the Wishlist with a toast when someone reserved it first", async () => {
    const takenLamp = friendWish({ reservation: reservation() });

    serve([[lamp], [takenLamp]], {
      body: { _tag: "WishAlreadyReserved" },
      status: 409,
    });

    await renderWishlist();
    await card("A lamp").getByRole("button", { name: "Reserve" }).click();
    await page
      .getByRole("dialog")
      .getByRole("button", { name: "Reserve" })
      .click();

    await expect
      .element(page.getByText("Someone reserved it just before you."))
      .toBeVisible();
    await expect
      .element(page.getByRole("region", { name: "Already reserved" }))
      .toHaveTextContent("Already reservedA lampReserved by Bob");
    await expect.element(page.getByRole("dialog")).not.toBeInTheDocument();
  });
});

describe("editing my Reservation", () => {
  it("edits my comment, starting from the one I wrote", async () => {
    const sent = serve([[kite]], {
      body: { comment: "Red one", wishId: kite.id },
      status: 200,
    });

    await renderWishlist();
    await openDetail("A kite");
    await detailAction("Edit comment").click();

    const field = page
      .getByRole("dialog", { name: "Your comment on A kite" })
      .getByLabelText("Comment (optional)");

    await expect.element(field).toHaveValue("Blue one");
    await field.fill("Red one");
    await page.getByRole("button", { name: "Save" }).click();

    await expect
      .element(page.getByRole("dialog", { name: "Your comment on A kite" }))
      .not.toBeInTheDocument();
    await expect
      .element(page.getByRole("dialog", { name: "A kite" }))
      .toBeVisible();
    expect(sent).toStrictEqual([
      {
        body: { comment: "Red one" },
        method: "PUT",
        path: `/api/wishes/${kite.id}/reservation`,
      },
    ]);
  });
});

describe("cancelling my Reservation", () => {
  it("cancels my Reservation", async () => {
    const sent = serve([[kite], [{ ...kite, reservation: null }]], {
      status: 204,
    });

    await renderWishlist();
    await openDetail("A kite");
    await detailAction("Cancel Reservation").click();

    await expect
      .element(page.getByText("Reservation cancelled."))
      .toBeVisible();
    await expect
      .element(
        page
          .getByRole("region", { name: "Still available" })
          .getByRole("button", { name: "Reserve" })
      )
      .toBeVisible();
    expect(sent).toStrictEqual([
      {
        method: "DELETE",
        path: `/api/wishes/${kite.id}/reservation`,
      },
    ]);
  });
});
