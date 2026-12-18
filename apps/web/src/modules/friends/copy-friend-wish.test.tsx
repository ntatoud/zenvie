import { describe, expect, it } from "vite-plus/test";
import { page } from "vite-plus/test/browser";

import {
  holdAnswers,
  renderRoutes,
  requestsSent,
  stubApi,
} from "#/lib/test-utils.tsx";
import type { Answer } from "#/lib/test-utils.tsx";
import { FriendWishlist } from "#/modules/friends/friend-wishlist.tsx";
import {
  ALICE,
  BOB,
  friendWish,
  friendWishlist,
  signedInClient,
  WISHLIST_ID,
} from "#/modules/friends/test-utils.tsx";
import type { SecretWishJson } from "#/modules/friends/test-utils.tsx";
import {
  bikeWish,
  birthday,
  christmas,
} from "#/modules/wishlists/test-utils.ts";

const lamp = friendWish({ note: "The green one", price: 4500 });

const secret = {
  ...friendWish({
    id: "0196f0c4-0000-7000-8000-000000000b05",
    title: "A scarf",
  }),
  addedBy: BOB,
  isMine: false,
} satisfies SecretWishJson;

const usChristmas = { ...christmas, currency: "USD" };

const MY_WISHLISTS: Answer = { body: [birthday, usChristmas], status: 200 };

const serve = (myWishlists: () => Answer = () => MY_WISHLISTS) =>
  stubApi(({ method, path }) => {
    if (method === "POST") {
      return { body: { ...bikeWish, id: crypto.randomUUID() }, status: 201 };
    }

    if (path === "/api/wishlists") {
      return myWishlists();
    }

    return {
      body: friendWishlist({ secretWishes: [secret], wishes: [lamp] }),
      status: 200,
    };
  });

const renderWishlist = async (copyWish: boolean) =>
  await renderRoutes(
    {
      "/": () => (
        <FriendWishlist handle={ALICE.handle} wishlistId={WISHLIST_ID} />
      ),
    },
    {
      client: signedInClient(),
      featureFlags: { "copy-wish": copyWish },
      toasts: true,
    }
  );

const openDetail = async (title: string) => {
  await page
    .getByRole("article", { name: title })
    .getByRole("button", { exact: true, name: title })
    .click();
};

const copyTo = page.getByRole("button", { name: "Copy to…" });

describe("Copy to… on a Wish of a Friend's Wishlist", () => {
  it("lists all my Wishlists and copies the Wish to the one picked", async () => {
    const sent = serve();
    await renderWishlist(true);

    await openDetail("A lamp");
    await copyTo.click();

    const dialog = page.getByRole("dialog", { name: "Copy A lamp to…" });
    await expect
      .element(dialog.getByText(/Alice is not told\./u))
      .toBeVisible();
    await expect
      .element(dialog.getByRole("button", { name: /Birthday/u }))
      .toBeVisible();
    await expect
      .element(dialog.getByText("Its price stays behind: USD"))
      .toBeVisible();
    await dialog.getByRole("button", { name: /Christmas/u }).click();

    await expect(requestsSent(sent, 1)).resolves.toStrictEqual([
      {
        body: { wishlistId: christmas.id },
        method: "POST",
        path: `/api/wishes/${lamp.id}/copy`,
      },
    ]);
    await expect.element(page.getByText("Copied to Christmas.")).toBeVisible();
  });

  it("copies a Secret Wish too", async () => {
    const sent = serve();
    await renderWishlist(true);

    await openDetail("A scarf");
    await copyTo.click();
    await page
      .getByRole("dialog", { name: "Copy A scarf to…" })
      .getByRole("button", { name: /Birthday/u })
      .click();

    await expect(requestsSent(sent, 1)).resolves.toMatchObject([
      { path: `/api/wishes/${secret.id}/copy` },
    ]);
  });

  it("says nothing of my Wishlists while they load", async () => {
    const { answer, held } = holdAnswers();
    serve(() => ({ ...MY_WISHLISTS, after: held }));
    await renderWishlist(true);

    await openDetail("A lamp");
    await copyTo.click();

    const dialog = page.getByRole("dialog", { name: "Copy A lamp to…" });
    await expect
      .element(dialog.getByText("Loading your Wishlists…"))
      .toBeInTheDocument();
    await expect
      .element(dialog.getByText("You have no Wishlist yet."))
      .not.toBeInTheDocument();
    answer();
    await expect
      .element(dialog.getByRole("button", { name: /Birthday/u }))
      .toBeVisible();
  });

  it("offers to try again when my Wishlists fail to load, then lists them", async () => {
    let failing = true;
    serve(() => (failing ? { status: 500 } : MY_WISHLISTS));
    await renderWishlist(true);

    await openDetail("A lamp");
    await copyTo.click();

    const dialog = page.getByRole("dialog", { name: "Copy A lamp to…" });
    await expect
      .element(dialog.getByText("Could not load your Wishlists."))
      .toBeVisible();
    await expect
      .element(dialog.getByText("You have no Wishlist yet."))
      .not.toBeInTheDocument();
    failing = false;
    await dialog.getByRole("button", { name: "Try again" }).click();
    await expect
      .element(dialog.getByRole("button", { name: /Birthday/u }))
      .toBeVisible();
  });

  it("says I have no Wishlist once the read finds none", async () => {
    serve(() => ({ body: [], status: 200 }));
    await renderWishlist(true);

    await openDetail("A lamp");
    await copyTo.click();

    await expect
      .element(page.getByText("You have no Wishlist yet."))
      .toBeVisible();
  });

  it("is not offered while the copy-wish Feature flag is off", async () => {
    serve();
    await renderWishlist(false);

    await openDetail("A lamp");

    await expect
      .element(
        page.getByRole("button", { exact: true, name: "Reserve" }).last()
      )
      .toBeVisible();
    await expect.element(copyTo).not.toBeInTheDocument();
  });
});
