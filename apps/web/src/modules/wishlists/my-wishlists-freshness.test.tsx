import { QueryClient } from "@tanstack/react-query";
import { Deferred, Effect } from "effect";
import { describe, expect, it, onTestFinished } from "vite-plus/test";
import { page } from "vite-plus/test/browser";

import { renderRoutes, stubApi } from "#/lib/test-utils.tsx";
import { useSwitchUser } from "#/modules/auth/current-user.ts";
import { MyWishlistsPage } from "#/modules/wishlists/my-wishlists-page.tsx";
import { BIRTHDAY_ID, birthday } from "#/modules/wishlists/test-utils.ts";
import { WishlistById } from "#/modules/wishlists/wishlist-by-id.tsx";

const kite = {
  contentUpdatedAt: "2026-11-30T10:00:00.000Z",
  createdAt: "2026-11-30T10:00:00.000Z",
  id: "0196f0c4-0000-7000-8000-000000000b02",
  imageUrl: null,
  note: null,
  pictureUrl: null,
  price: null,
  title: "A kite",
  url: null,
};

const SignOut = () => {
  const switchUser = useSwitchUser();

  return (
    <button
      onClick={() => {
        switchUser("/sign-in").catch(reportError);
      }}
      type="button"
    >
      Sign out
    </button>
  );
};

describe("My Wishlists, kept current", () => {
  it("counts a Wish added on the Wishlist's page once back on My Wishlists", async () => {
    let wishCount = 0;

    stubApi(({ method, path }) => {
      if (method === "POST") {
        wishCount += 1;

        return { body: kite, status: 201 };
      }

      return {
        body: path === "/api/wishlists" ? [{ ...birthday, wishCount }] : [],
        status: 200,
      };
    });

    const router = await renderRoutes(
      {
        "/": MyWishlistsPage,
        "/wishlists/$id": () => <WishlistById id={BIRTHDAY_ID} />,
      },
      {
        at: `/wishlists/${BIRTHDAY_ID}`,
        client: new QueryClient({
          defaultOptions: { queries: { staleTime: 30_000 } },
        }),
      }
    );

    await page.getByRole("button", { name: "Add a Wish" }).first().click();
    await page.getByRole("textbox", { name: "Title" }).fill("A kite");
    await page.getByRole("button", { exact: true, name: "Add" }).click();
    await expect.element(page.getByRole("dialog")).not.toBeInTheDocument();
    await router.navigate({ to: "/" });

    await expect
      .poll(
        () =>
          page.getByRole("link", { name: /Birthday/u }).element().textContent
      )
      .toBe("Birthday1 WishAll Friends");
  });

  it("shows nothing of the previous User's Wishlists after a Sign-out", async () => {
    const nextUser = Effect.runSync(Deferred.make<undefined>());
    let signedOut = false;

    stubApi(async () => {
      if (signedOut) {
        await Effect.runPromise(Deferred.await(nextUser));
      }

      return { body: [birthday], status: 200 };
    });
    onTestFinished(() => {
      Effect.runSync(Deferred.succeed(nextUser, undefined));
    });

    const router = await renderRoutes({
      "/": () => (
        <>
          <MyWishlistsPage />
          <SignOut />
        </>
      ),
      "/sign-in": () => <p>Sign in</p>,
    });

    await expect
      .element(page.getByRole("link", { name: /Birthday/u }))
      .toBeVisible();
    signedOut = true;
    await page.getByRole("button", { name: "Sign out" }).click();
    await expect.element(page.getByText("Sign in")).toBeVisible();
    await router.navigate({ to: "/" });

    await expect
      .element(page.getByText("Loading your Wishlists…"))
      .toBeInTheDocument();
    await expect
      .element(page.getByRole("link", { name: /Birthday/u }))
      .not.toBeInTheDocument();
  });
});
