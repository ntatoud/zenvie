import { Schema } from "effect";
import { describe, expect, it, vi } from "vite-plus/test";
import { page } from "vite-plus/test/browser";

import { NewWishlist } from "@zenvie/contracts/wishlists/wishlist";

import { bodies, renderRoutes, stubApi } from "#/lib/test-utils.tsx";
import { MyWishlistsPage } from "#/modules/wishlists/my-wishlists-page.tsx";
import {
  CREATED_ID,
  birthday,
  christmas,
} from "#/modules/wishlists/test-utils.ts";
import type { ListedWishlistJson } from "#/modules/wishlists/test-utils.ts";

const decodeNewWishlist = Schema.decodeUnknownSync(NewWishlist);

vi.setConfig({ testTimeout: 15_000 });

const wedding: ListedWishlistJson = {
  ...birthday,
  eventDate: "2026-06-13",
  id: "0196f0c4-0000-7000-8000-00000000000c",
  isPast: true,
  name: "Wedding",
  wishCount: 3,
};

/**
 * Answers the API as a server holding `wishlists` would. A create answers
 * `created` (201) with the payload it was sent, or the limit error (409) once
 * `full`. Returns the requests other than reads.
 */
const serve = (
  wishlists: readonly ListedWishlistJson[],
  { full = false }: { readonly full?: boolean } = {}
) =>
  stubApi(({ body, method }) => {
    if (method !== "POST") {
      return { body: wishlists, status: 200 };
    }

    if (full) {
      return { body: { _tag: "WishlistLimitReached" }, status: 409 };
    }

    const payload = decodeNewWishlist(body);

    return {
      body: {
        audience: payload.audience ?? { kind: "all-friends" },
        createdAt: "2026-12-02T10:00:00.000Z",
        currency: payload.currency,
        eventDate: payload.eventDate ?? null,
        id: CREATED_ID,
        name: payload.name,
      },
      status: 201,
    };
  });

/** The page at `/`, and a stand-in for one Wishlist at `/wishlists/<id>`. */
const renderPage = async () =>
  await renderRoutes({
    "/": MyWishlistsPage,
    "/wishlists/$id": () => <p>One Wishlist</p>,
  });

const openCreate = async () => {
  await page.getByRole("button", { name: "Create a Wishlist" }).click();
  await expect.element(page.getByRole("dialog")).toBeVisible();
};

const submitCreate = async () => {
  await page
    .getByRole("dialog")
    .getByRole("button", { exact: true, name: "Create" })
    .click();
};

describe("My Wishlists, listed", () => {
  it("lists each Wishlist in the order the server gives, its event date when set, marks a past one, counts its Wishes, and says who sees it", async () => {
    serve([christmas, birthday, wedding]);

    await renderPage();

    await expect
      .element(page.getByRole("heading", { level: 1 }))
      .toHaveTextContent("My Wishlists");

    // Each row: its name, its event date when set, the mark of a past one,
    // how many Wishes it holds, then who sees it.
    await expect
      .poll(() =>
        page
          .getByRole("listitem")
          .elements()
          .map((item) => item.textContent)
      )
      .toStrictEqual([
        "ChristmasDec 25, 20261 WishAll Friends",
        "BirthdayNo Wish yetAll Friends",
        "WeddingJun 13, 2026Past3 WishesAll Friends",
      ]);
  });

  it("opens a Wishlist at /wishlists/<id>", async () => {
    serve([christmas, birthday]);

    const router = await renderPage();

    await expect
      .element(page.getByRole("link", { name: /Birthday/u }))
      .toHaveAttribute("href", `/wishlists/${birthday.id}`);
    await page.getByRole("link", { name: /Birthday/u }).click();

    await expect.element(page.getByText("One Wishlist")).toBeVisible();
    expect(router.state.location.pathname).toBe(`/wishlists/${birthday.id}`);
  });

  it("offers to create a Wishlist when there is none", async () => {
    serve([]);

    await renderPage();

    await expect.element(page.getByText("No Wishlist yet")).toBeVisible();
    await expect
      .element(page.getByRole("button", { name: "Create a Wishlist" }))
      .toBeVisible();
  });
});

describe("My Wishlists, creating one", () => {
  it("creates a Wishlist with a name and a currency, without a date, then opens it", async () => {
    const sent = serve([]);

    const router = await renderPage();

    await openCreate();
    await page.getByRole("textbox", { name: "Name" }).fill("  Housewarming ");
    await submitCreate();

    await expect.element(page.getByText("One Wishlist")).toBeVisible();
    expect(router.state.location.pathname).toBe(`/wishlists/${CREATED_ID}`);
    expect(bodies(sent)).toStrictEqual([
      {
        audience: { kind: "all-friends" },
        currency: "EUR",
        eventDate: null,
        name: "Housewarming",
      },
    ]);
  });

  it("creates a Wishlist with an event date, then opens it", async () => {
    const sent = serve([birthday]);

    const router = await renderPage();

    await openCreate();
    await page.getByRole("textbox", { name: "Name" }).fill("Christmas");
    await page.getByLabelText("Event date (optional)").fill("2026-12-25");
    await submitCreate();

    await expect.element(page.getByText("One Wishlist")).toBeVisible();
    expect(router.state.location.pathname).toBe(`/wishlists/${CREATED_ID}`);
    expect(bodies(sent)).toStrictEqual([
      {
        audience: { kind: "all-friends" },
        currency: "EUR",
        eventDate: "2026-12-25",
        name: "Christmas",
      },
    ]);
  });

  it("creates a Wishlist with an event date picked in the calendar", async () => {
    const sent = serve([birthday]);

    await renderPage();

    await openCreate();
    await page.getByRole("textbox", { name: "Name" }).fill("Christmas");
    // A typed date opens the calendar on its month.
    await page.getByLabelText("Event date (optional)").fill("2026-12-01");
    await page.getByRole("button", { name: "Choose a date" }).click();
    await page
      .getByRole("gridcell", { name: "Friday, December 25, 2026" })
      .click();
    await submitCreate();

    await expect.element(page.getByText("One Wishlist")).toBeVisible();
    expect(bodies(sent)).toStrictEqual([
      {
        audience: { kind: "all-friends" },
        currency: "EUR",
        eventDate: "2026-12-25",
        name: "Christmas",
      },
    ]);
  });

  it("shows the limit error from the server at 20 Wishlists, and stays on the list", async () => {
    serve([birthday], { full: true });

    const router = await renderPage();

    await openCreate();
    await page.getByRole("textbox", { name: "Name" }).fill("One more");
    await submitCreate();

    await expect
      .element(
        // The form also announces it in a status, read by a screen reader.
        page
          .getByText(
            "You already have 20 Wishlists, the most you can own. Delete one to create another."
          )
          .first()
      )
      .toBeVisible();
    expect(router.state.location.pathname).toBe("/");
  });
});
