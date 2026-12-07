import { Schema } from "effect";
import { describe, expect, it } from "vite-plus/test";
import { page, userEvent } from "vite-plus/test/browser";

import { Wishlist } from "@zenvie/contracts/wishlists/wishlist";

import { renderRoutes, serveImage, stubApi } from "#/lib/test-utils.tsx";
import { OwnedWishlist } from "#/modules/wishlists/owned-wishlist.tsx";

const wishlist = Schema.decodeUnknownSync(Wishlist)({
  audience: { kind: "all-friends" },
  createdAt: new Date(),
  currency: "EUR",
  eventDate: null,
  id: "0196f0c4-0000-7000-8000-00000000000a",
  name: "Birthday",
});

interface WishJson {
  readonly contentUpdatedAt: string;
  readonly createdAt: string;
  readonly id: string;
  readonly imageUrl: string | null;
  readonly note: string | null;
  readonly price: number | null;
  readonly title: string;
  readonly url: string | null;
}

interface ArchivedWishJson extends WishJson {
  readonly archiveReason: string;
  readonly archivedAt: string;
}

const bike: WishJson = {
  contentUpdatedAt: "2026-11-30T10:00:00.000Z",
  createdAt: "2026-11-30T10:00:00.000Z",
  id: "0196f0c4-0000-7000-8000-000000000b01",
  imageUrl: "https://www.example.com/bike.jpg",
  note: "The blue one",
  price: 24_999,
  title: "A bike",
  url: "https://www.example.com/bike",
};

const book: WishJson = {
  ...bike,
  id: "0196f0c4-0000-7000-8000-000000000b02",
  imageUrl: null,
  note: null,
  price: null,
  title: "A book",
  url: null,
};

const archivedBike: ArchivedWishJson = {
  ...bike,
  archiveReason: "Received",
  archivedAt: "2026-11-30T12:00:00.000Z",
};

const archivedBook: ArchivedWishJson = {
  ...book,
  archiveReason: "NoLongerWanted",
  archivedAt: "2026-11-29T12:00:00.000Z",
};

/**
 * Answers the API as a server holding `wishes` and the archived Wishes of
 * `history` would. A POST answers a Wish of its own: the tests read what was
 * sent. Returns the requests other than reads.
 */
const serve = (
  wishes: readonly WishJson[],
  history: readonly ArchivedWishJson[] = []
) =>
  stubApi(({ method, path }) => {
    if (path.endsWith("/archive")) {
      return { body: method === "POST" ? archivedBike : bike, status: 200 };
    }

    if (path.endsWith("/history")) {
      return { body: history, status: 200 };
    }

    return method === "POST"
      ? {
          body: { ...bike, id: "0196f0c4-0000-7000-8000-000000000b03" },
          status: 201,
        }
      : { body: wishes, status: 200 };
  });

const renderSection = async () =>
  await renderRoutes({ "/": () => <OwnedWishlist wishlist={wishlist} /> });

describe("the Wishes of My Wishlist, listed", () => {
  it("invites the Owner to add a first Wish when there is none", async () => {
    serve([]);

    await renderSection();

    await expect.element(page.getByText("No Wish yet")).toBeVisible();
    await expect
      .element(page.getByRole("button", { name: "Add a Wish" }).first())
      .toBeVisible();
  });

  it("shows each Wish as a card: image, title, price, link domain and note", async () => {
    serve([bike, book]);
    serveImage(bike.imageUrl ?? "");

    await renderSection();

    const card = page.getByRole("button", { name: "A bike" });
    await expect
      .element(card)
      .toHaveTextContent("A bikeThe blue one€249.99example.com");
    // The image is decorative: the card's title names the Wish.
    expect(card.element().querySelector("img")?.getAttribute("src")).toBe(
      bike.imageUrl
    );
    expect(
      page
        .getByRole("button", { name: "A book" })
        .element()
        .querySelector("img")
    ).toBeNull();
    // Newest first, as the API lists them.
    expect(
      page
        .getByRole("button", { name: /^A b/u })
        .elements()
        .map((element) => element.textContent.slice(0, 6))
    ).toStrictEqual(["A bike", "A book"]);
  });

  it("shows no image when its link does not load", async () => {
    serve([{ ...bike, imageUrl: "https://image.invalid/bike.jpg" }]);

    await renderSection();
    const card = page.getByRole("button", { name: "A bike" });
    await expect.element(card).toBeVisible();

    await expect.poll(() => card.element().querySelector("img")).toBeNull();
  });
});

describe("a Wish card, its actions", () => {
  it("opens the actions of a Wish when its card is tapped", async () => {
    serve([bike]);

    await renderSection();
    await page.getByRole("button", { name: "A bike" }).click();

    await expect
      .element(page.getByRole("menuitem", { name: "Edit" }))
      .toBeVisible();
    await expect
      .element(page.getByRole("menuitem", { name: "Delete" }))
      .toBeVisible();
  });

  it("opens the link of a Wish in a new tab from its actions", async () => {
    serve([bike]);

    await renderSection();
    await page.getByRole("button", { name: "A bike" }).click();

    const open = page.getByRole("menuitem", { name: "Open link" });
    await expect.element(open).toHaveAttribute("href", bike.url);
    await expect.element(open).toHaveAttribute("target", "_blank");
    await expect.element(open).toHaveAttribute("rel", "noopener noreferrer");
  });

  it("offers no link to open for a Wish without one", async () => {
    serve([book]);

    await renderSection();
    await page.getByRole("button", { name: "A book" }).click();

    await expect
      .element(page.getByRole("menuitem", { name: "Edit" }))
      .toBeVisible();
    await expect
      .element(page.getByRole("menuitem", { name: "Open link" }))
      .not.toBeInTheDocument();
  });
});

describe("a Wish, edited and deleted", () => {
  it("edits a Wish from its card, the form starting from the Wish", async () => {
    const sent = serve([bike]);

    await renderSection();
    await page.getByRole("button", { name: "A bike" }).click();
    await page.getByRole("menuitem", { name: "Edit" }).click();

    const price = page.getByRole("textbox", {
      name: "Price in EUR (optional)",
    });

    await expect.element(price).toHaveValue("249.99");
    await price.fill("199,50");
    await page.getByRole("button", { name: "Save" }).click();

    await expect
      .poll(() => sent.find(({ method }) => method === "PUT"))
      .toStrictEqual({
        body: {
          imageUrl: "https://www.example.com/bike.jpg",
          note: "The blue one",
          price: 19_950,
          title: "A bike",
          url: "https://www.example.com/bike",
        },
        method: "PUT",
        path: `/api/wishes/${bike.id}`,
      });
  });

  it("asks before deleting a Wish", async () => {
    const sent = serve([bike]);

    await renderSection();
    await page.getByRole("button", { name: "A bike" }).click();
    await page.getByRole("menuitem", { name: "Delete" }).click();

    await expect
      .element(page.getByRole("alertdialog", { name: "Delete A bike?" }))
      .toBeVisible();
    expect(sent.some(({ method }) => method === "DELETE")).toBeFalsy();

    await page.getByRole("button", { name: "Delete" }).click();

    await expect
      .poll(() => sent.find(({ method }) => method === "DELETE")?.path)
      .toBe(`/api/wishes/${bike.id}`);
  });
});

// A press during a popup's exit animation lands on what fades out.
const allClosed = async () => {
  await expect.element(page.getByRole("menu")).not.toBeInTheDocument();
  await expect.element(page.getByRole("dialog")).not.toBeInTheDocument();
};

describe("a Wish's dialogs, shared by every card", () => {
  it("opens for the Wish of the card they came from, and give the focus back to that card", async () => {
    serve([bike, book]);

    await renderSection();
    const bikeCard = page.getByRole("button", { name: "A bike" });
    const bookCard = page.getByRole("button", { name: "A book" });

    await bookCard.click();
    await page.getByRole("menuitem", { name: "Edit" }).click();
    await expect
      .element(page.getByRole("textbox", { name: "Title" }))
      .toHaveValue("A book");
    await userEvent.keyboard("{Escape}");
    await expect.element(bookCard).toHaveFocus();
    await allClosed();

    await bikeCard.click();
    await page.getByRole("menuitem", { name: "Edit" }).click();
    await expect
      .element(page.getByRole("textbox", { name: "Title" }))
      .toHaveValue("A bike");
    await userEvent.keyboard("{Escape}");
    await expect.element(bikeCard).toHaveFocus();
    await allClosed();

    await bookCard.click();
    await page.getByRole("menuitem", { name: "Delete" }).click();
    await page
      .getByRole("alertdialog", { name: "Delete A book?" })
      .getByRole("button", { name: "Cancel" })
      .click();
    await expect.element(bookCard).toHaveFocus();
  });
});

describe("a Wish, added", () => {
  it("adds a Wish from the floating button, its price in minor units", async () => {
    const sent = serve([bike]);

    await renderSection();
    await page.getByRole("button", { name: "Add a Wish" }).click();
    await page.getByRole("textbox", { name: "Title" }).fill("  A kite ");
    await page
      .getByRole("textbox", { name: "Price in EUR (optional)" })
      .fill("12.5");
    await page
      .getByRole("textbox", { name: "Image link (optional)" })
      .fill("https://example.com/kite.png");
    await page.getByRole("button", { exact: true, name: "Add" }).click();

    await expect
      .poll(() => sent.find(({ method }) => method === "POST"))
      .toStrictEqual({
        body: {
          imageUrl: "https://example.com/kite.png",
          note: null,
          price: 1250,
          title: "A kite",
          url: null,
        },
        method: "POST",
        path: `/api/wishlists/${wishlist.id}/wishes`,
      });
  });

  it("adds a Wish from a labelled button in the header on a wide screen", async () => {
    serve([bike]);
    await page.viewport(1280, 800);

    await renderSection();
    const add = page.getByRole("button", { name: "Add a Wish" });

    await expect.element(add).toHaveTextContent("Add a Wish");
    await add.click();
    await expect
      .element(page.getByRole("textbox", { name: "Title" }))
      .toBeVisible();
  });

  it("keeps the floating button, without a label, on a phone", async () => {
    serve([bike]);
    await page.viewport(390, 800);

    await renderSection();

    await expect
      .element(page.getByRole("button", { name: "Add a Wish" }))
      .toHaveTextContent("");
  });
});

describe("a Wish, refused when its link is bad", () => {
  it("refuses a link that is not a web link, and sends nothing", async () => {
    const sent = serve([]);

    await renderSection();
    await page.getByRole("button", { name: "Add a Wish" }).first().click();
    await page.getByRole("textbox", { name: "Title" }).fill("A kite");
    await page
      .getByRole("textbox", { name: "Link (optional)" })
      .fill("kite shop");
    await page.getByRole("button", { exact: true, name: "Add" }).click();

    await expect
      .element(page.getByRole("textbox", { name: "Link (optional)" }))
      .toHaveAccessibleDescription(
        "Enter a link that starts with http:// or https://."
      );
    expect(sent.some(({ method }) => method === "POST")).toBeFalsy();
  });
});

describe("the History of My Wishlist", () => {
  it("opens on the Wishes tab, and shows History when its tab is chosen", async () => {
    serve([bike], [archivedBook]);

    await renderSection();

    await expect
      .element(page.getByRole("tab", { name: "Wishes" }))
      .toHaveAttribute("aria-selected", "true");
    await expect
      .element(page.getByRole("button", { name: "A bike" }))
      .toBeVisible();

    await page.getByRole("tab", { name: "History" }).click();

    await expect
      .element(page.getByRole("button", { name: "Restore A book" }))
      .toBeVisible();
    await expect
      .element(page.getByRole("button", { name: "A bike" }))
      .not.toBeInTheDocument();
  });

  it("tells the Owner what History is for when it is empty", async () => {
    serve([bike]);

    await renderSection();
    await page.getByRole("tab", { name: "History" }).click();

    await expect.element(page.getByText("Nothing in History")).toBeVisible();
  });

  it("lists History with each Wish's reason and the day it was archived", async () => {
    serve([], [archivedBike, archivedBook]);

    await renderSection();
    await page.getByRole("tab", { name: "History" }).click();

    const items = page.getByRole("listitem");
    await expect.element(items.first()).toBeVisible();
    expect(
      items.elements().map((element) => element.textContent)
    ).toStrictEqual([
      "A bikeReceived · Nov 30, 2026€249.99Restore",
      "A bookNo longer wanted · Nov 29, 2026Restore",
    ]);
  });
});

describe("a Wish, restored and archived", () => {
  it("restores a Wish from History", async () => {
    const sent = serve([], [archivedBike]);

    await renderSection();
    await page.getByRole("tab", { name: "History" }).click();
    await page.getByRole("button", { name: "Restore A bike" }).click();

    await expect
      .poll(() => sent.find(({ method }) => method === "DELETE"))
      .toStrictEqual({
        method: "DELETE",
        path: `/api/wishes/${bike.id}/archive`,
      });
  });

  it("archives a Wish with the reason picked in its dialog", async () => {
    const sent = serve([bike]);

    await renderSection();
    await page.getByRole("button", { name: "A bike" }).click();
    await page.getByRole("menuitem", { name: "Archive" }).click();

    const dialog = page.getByRole("dialog", { name: "Archive A bike" });
    await expect.element(dialog).toBeVisible();
    // The reasons, in order; the dialog's Close button has no text.
    expect(
      dialog
        .getByRole("button")
        .elements()
        .filter((element) => element.textContent !== "")
        .map((element) => element.textContent)
    ).toStrictEqual([
      "I received it",
      "I already have it",
      "I no longer want it",
    ]);

    await dialog.getByRole("button", { name: "I already have it" }).click();

    await expect
      .poll(() => sent.find(({ method }) => method === "POST"))
      .toStrictEqual({
        body: { reason: "AlreadyHave" },
        method: "POST",
        path: `/api/wishes/${bike.id}/archive`,
      });
    await expect.element(dialog).not.toBeInTheDocument();
  });
});
