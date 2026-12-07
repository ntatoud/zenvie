import { describe, expect, it } from "vite-plus/test";
import { page } from "vite-plus/test/browser";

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

/**
 * Serves the Wishlist from `wishlists`, the next one after each request that
 * changes something (the last one stays), and answers those requests with
 * `answer`. Returns them. Counting reads instead would count a read the test
 * before left in flight, which the shared MSW worker answers here.
 */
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

const tapped = (element: Element) => {
  const { height, left, top, width } = element.getBoundingClientRect();

  return document.elementFromPoint(left + width / 2, top + height / 2);
};

describe("what a Friend's Wishlist offers on a Wish", () => {
  it("offers Reserve on an available Wish, a menu on mine, nothing on another's", async () => {
    serve([[lamp, kite, teapot]], { status: 500 });

    await renderWishlist();

    await expect
      .element(card("A lamp").getByRole("button", { name: "Reserve" }))
      .toBeVisible();
    await card("A kite")
      .getByRole("button", { name: "Your Reservation" })
      .click();
    await expect
      .element(page.getByRole("menuitem", { name: "Edit comment" }))
      .toBeVisible();
    await expect
      .element(page.getByRole("menuitem", { name: "Cancel Reservation" }))
      .toBeVisible();
    await expect
      .element(card("A teapot").getByRole("button"))
      .not.toBeInTheDocument();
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
  it("opens a Wish's link from a tap anywhere on its card, but on Reserve and my comment", async () => {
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

    const linkOf = (title: string) => card(title).getByRole("link").element();

    expect(tapped(card("A teapot").getByText("A teapot").element())).toBe(
      linkOf("A teapot")
    );
    expect(
      tapped(card("A teapot").getByText("Reserved by Bob").element())
    ).toBe(linkOf("A teapot"));

    expect(tapped(card("A kite").getByText("Reserved by you").element())).toBe(
      linkOf("A kite")
    );
    expect(
      tapped(card("A kite").getByText("Blue one").element())?.closest("button")
    ).toBe(
      card("A kite").getByRole("button", { name: "Your Reservation" }).element()
    );
    expect(
      tapped(card("A lamp").getByRole("button", { name: "Reserve" }).element())
    ).toBe(card("A lamp").getByRole("button", { name: "Reserve" }).element());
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
      .toHaveTextContent("Already reservedA lampWith SamReserved by you");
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
    await card("A kite")
      .getByRole("button", { name: "Your Reservation" })
      .click();
    await page.getByRole("menuitem", { name: "Edit comment" }).click();

    const field = page
      .getByRole("dialog", { name: "Your comment on A kite" })
      .getByLabelText("Comment (optional)");

    await expect.element(field).toHaveValue("Blue one");
    await field.fill("Red one");
    await page.getByRole("button", { name: "Save" }).click();

    await expect.element(page.getByRole("dialog")).not.toBeInTheDocument();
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
    await card("A kite")
      .getByRole("button", { name: "Your Reservation" })
      .click();
    await page.getByRole("menuitem", { name: "Cancel Reservation" }).click();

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
