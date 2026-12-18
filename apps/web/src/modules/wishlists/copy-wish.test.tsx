import { describe, expect, it } from "vite-plus/test";
import { page } from "vite-plus/test/browser";

import { renderRoutes, requestsSent, stubApi } from "#/lib/test-utils.tsx";
import {
  BIRTHDAY_ID,
  archivedBookWish,
  bikeWish,
  birthday,
  christmas,
} from "#/modules/wishlists/test-utils.ts";
import { WishlistById } from "#/modules/wishlists/wishlist-by-id.tsx";

const usChristmas = { ...christmas, currency: "USD" };

const serve = () =>
  stubApi(({ method, path }) => {
    if (method === "POST") {
      return { body: { ...bikeWish, id: crypto.randomUUID() }, status: 201 };
    }

    if (path === "/api/wishlists") {
      return { body: [birthday, usChristmas], status: 200 };
    }

    return {
      body: path.endsWith("/history") ? [archivedBookWish] : [bikeWish],
      status: 200,
    };
  });

const renderBirthday = async (copyWish: boolean) =>
  await renderRoutes(
    { "/wishlists/$id": () => <WishlistById id={BIRTHDAY_ID} /> },
    {
      at: `/wishlists/${BIRTHDAY_ID}`,
      featureFlags: { "copy-wish": copyWish },
      toasts: true,
    }
  );

const copyTo = page.getByRole("button", { name: "Copy to…" });

describe("Copy to… on a Wish of mine", () => {
  it("lists my other Wishlists and copies the Wish to the one picked", async () => {
    const sent = serve();
    await renderBirthday(true);

    await page.getByRole("button", { name: "A bike" }).click();
    await copyTo.click();

    const dialog = page.getByRole("dialog", { name: "Copy A bike to…" });
    await expect
      .element(dialog.getByRole("button", { name: /Birthday/u }))
      .not.toBeInTheDocument();
    await expect
      .element(dialog.getByText("Its price stays behind: USD"))
      .toBeVisible();
    await dialog.getByRole("button", { name: /Christmas/u }).click();

    await expect(requestsSent(sent, 1)).resolves.toStrictEqual([
      {
        body: { wishlistId: christmas.id },
        method: "POST",
        path: `/api/wishes/${bikeWish.id}/copy`,
      },
    ]);
    await expect.element(page.getByText("Copied to Christmas.")).toBeVisible();
  });

  it("copies an archived Wish from History", async () => {
    const sent = serve();
    await renderBirthday(true);

    await page.getByRole("tab", { name: "History" }).click();
    await page.getByRole("button", { name: "A book" }).click();
    await copyTo.click();
    await page
      .getByRole("dialog", { name: "Copy A book to…" })
      .getByRole("button", { name: /Christmas/u })
      .click();

    await expect(requestsSent(sent, 1)).resolves.toMatchObject([
      { path: `/api/wishes/${archivedBookWish.id}/copy` },
    ]);
  });

  it("is not offered while the copy-wish Feature flag is off", async () => {
    serve();
    await renderBirthday(false);

    await page.getByRole("button", { name: "A bike" }).click();

    await expect
      .element(page.getByRole("button", { name: "Edit" }))
      .toBeVisible();
    await expect.element(copyTo).not.toBeInTheDocument();
  });
});
