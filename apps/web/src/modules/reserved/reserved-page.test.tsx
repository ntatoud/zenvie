import { describe, expect, it } from "vite-plus/test";
import { page } from "vite-plus/test/browser";

import { calls, renderRoutes, stubApi } from "#/lib/test-utils.tsx";
import { ReservedPage } from "#/modules/reserved/reserved-page.tsx";

const ALICE = {
  displayName: "Alice",
  handle: "alice",
  id: "0196f0c4-0000-7000-8000-0000000000a1",
};

const BOB = {
  displayName: "Bob",
  handle: "bob",
  id: "0196f0c4-0000-7000-8000-0000000000b0",
};

const lamp = {
  comment: "With Sam",
  currency: "EUR",
  note: null,
  pictureUrl: null,
  price: 1999,
  secret: false,
  state: { _tag: "Active" },
  title: "A lamp",
  updatedSinceReserved: true,
  url: null,
  wishId: "0196f0c4-0000-7000-8000-000000000c01",
  wishlistName: "Birthday",
};

const tent = {
  ...lamp,
  comment: null,
  state: { _tag: "Archived", reason: "Received" },
  title: "A tent",
  updatedSinceReserved: false,
  wishId: "0196f0c4-0000-7000-8000-000000000c02",
};

const kite = {
  ...tent,
  state: { _tag: "WishDeleted" },
  title: "A kite",
  wishId: "0196f0c4-0000-7000-8000-000000000c03",
};

const scarf = {
  ...tent,
  state: { _tag: "WishlistDeleted" },
  title: "A scarf",
  wishId: "0196f0c4-0000-7000-8000-000000000c04",
  wishlistName: "Christmas",
};

type Reservation = Omit<
  typeof lamp | typeof tent | typeof kite | typeof scarf,
  "pictureUrl"
> & { readonly pictureUrl: string | null };

interface Group {
  readonly owner: typeof ALICE;
  readonly reservations: readonly Reservation[];
}

const serve = (
  reads: readonly (readonly Group[])[],
  status: number,
  { loadFails = false }: { readonly loadFails?: boolean } = {}
) => {
  let count = 0;

  return stubApi(({ method }) => {
    if (method !== "GET") {
      count += 1;

      return { status };
    }

    if (loadFails) {
      return { body: { message: "down" }, status: 500 };
    }

    const groups = reads[Math.min(count, reads.length - 1)] ?? [];

    return { body: groups, status: 200 };
  });
};

const renderPage = async () =>
  await renderRoutes({ "/": ReservedPage }, { toasts: true });

const item = (text: string) =>
  page.getByRole("listitem").filter({ hasText: text });

describe("the Reserved page, its Reservations", () => {
  it("says nothing is reserved yet", async () => {
    serve([[]], 500);

    await renderPage();

    await expect.element(page.getByText("Nothing reserved yet")).toBeVisible();
  });

  it("offers to try again when the load fails", async () => {
    serve([[]], 500, { loadFails: true });

    await renderPage();

    await expect
      .element(page.getByText("Could not load your Reservations."))
      .toBeVisible();
    await expect
      .element(page.getByRole("button", { name: "Try again" }))
      .toBeVisible();
  });

  it("groups my Reservations by Friend, each linking to their Wishlist", async () => {
    serve(
      [
        [
          { owner: ALICE, reservations: [lamp] },
          { owner: BOB, reservations: [{ ...tent, title: "A drum" }] },
        ],
      ],
      500
    );

    await renderPage();

    await expect
      .element(page.getByRole("link", { name: "Alice's Wishlist" }))
      .toHaveAttribute("href", "/friends/alice");
    await expect
      .element(page.getByRole("link", { name: "Bob's Wishlist" }))
      .toHaveAttribute("href", "/friends/bob");
    await expect
      .element(
        page
          .getByRole("region", { name: "Bob's Wishlist" })
          .getByText("Bob has received it")
      )
      .toBeVisible();
  });

  it("shows an active Reservation with its comment, whether it changed, Edit comment and Cancel", async () => {
    serve([[{ owner: ALICE, reservations: [lamp] }]], 500);

    await renderPage();

    await expect.element(item("A lamp").getByText("With Sam")).toBeVisible();
    await expect
      .element(item("A lamp").getByText("Updated since you reserved it"))
      .toBeVisible();
    await expect
      .element(item("A lamp").getByRole("button", { name: "Edit comment" }))
      .toBeVisible();
    await expect
      .element(
        item("A lamp").getByRole("button", { name: "Cancel Reservation" })
      )
      .toBeVisible();
  });

  it("shows the Wish's picture, framed whole", async () => {
    const pictureUrl = "/pictures/placeholder.webp";
    serve([[{ owner: ALICE, reservations: [{ ...lamp, pictureUrl }] }]], 500);

    await renderPage();

    await expect
      .poll(() =>
        document
          .querySelector(`img[src="${pictureUrl}"]`)
          ?.classList.contains("object-contain")
      )
      .toBe(true);
  });

  it("marks a Secret Wish, under its Owner with its Wishlist's name", async () => {
    const drum = {
      ...lamp,
      secret: true,
      title: "A secret drum",
      wishId: "0196f0c4-0000-7000-8000-000000000c05",
    };

    serve([[{ owner: ALICE, reservations: [lamp, drum] }]], 500);

    await renderPage();

    const secret = page
      .getByRole("region", { name: "Alice's Wishlist" })
      .getByRole("listitem")
      .filter({ hasText: "A secret drum" });

    await expect.element(secret.getByText("Secret Wish")).toBeVisible();
    await expect
      .element(secret.getByText("On the Wishlist Birthday"))
      .toBeVisible();
    await expect
      .element(item("A lamp").getByText("Secret Wish"))
      .not.toBeInTheDocument();
  });

  it("names the Wishlist of each Wish, once for a deleted Wishlist", async () => {
    serve(
      [
        [
          {
            owner: ALICE,
            reservations: [
              lamp,
              { ...tent, wishlistName: "Wedding" },
              { ...kite, wishlistName: "Housewarming" },
              scarf,
            ],
          },
        ],
      ],
      500
    );

    await renderPage();

    await expect
      .element(item("A lamp").getByText("On the Wishlist Birthday"))
      .toBeVisible();
    await expect
      .element(item("A tent").getByText("On the Wishlist Wedding"))
      .toBeVisible();
    await expect
      .element(item("A kite").getByText("On the Wishlist Housewarming"))
      .toBeVisible();
    await expect
      .element(
        item("A scarf").getByText("The Wishlist Christmas was deleted by Alice")
      )
      .toBeVisible();
    await expect
      .element(item("A scarf").getByText("On the Wishlist Christmas"))
      .not.toBeInTheDocument();
  });
});

describe("the Reserved page, left and cancelled Reservations", () => {
  it("shows why an archived Wish left, with no Cancel", async () => {
    serve([[{ owner: ALICE, reservations: [tent] }]], 500);

    await renderPage();

    await expect
      .element(item("A tent").getByText("Alice has received it"))
      .toBeVisible();
    await expect
      .element(item("A tent").getByRole("button"))
      .not.toBeInTheDocument();
  });

  it("greys out a deleted Wish or Wishlist, and dismisses it", async () => {
    const sent = serve(
      [
        [{ owner: ALICE, reservations: [kite, scarf] }],
        [{ owner: ALICE, reservations: [scarf] }],
      ],
      204
    );

    await renderPage();

    await expect
      .element(page.getByText("A kite, removed by Alice"))
      .toBeVisible();
    await expect
      .element(page.getByText("The Wishlist Christmas was deleted by Alice"))
      .toBeVisible();

    await page.getByRole("button", { name: "Dismiss A kite" }).click();

    await expect
      .element(page.getByText("A kite, removed by Alice"))
      .not.toBeInTheDocument();
    expect(calls(sent)).toStrictEqual([
      `DELETE /api/reservations/${kite.wishId}`,
    ]);
  });

  it("cancels an active Reservation", async () => {
    const sent = serve([[{ owner: ALICE, reservations: [lamp] }], []], 204);

    await renderPage();
    await item("A lamp")
      .getByRole("button", { name: "Cancel Reservation" })
      .click();

    await expect.element(page.getByText("Nothing reserved yet")).toBeVisible();
    expect(calls(sent)).toStrictEqual([
      `DELETE /api/wishes/${lamp.wishId}/reservation`,
    ]);
  });
});
