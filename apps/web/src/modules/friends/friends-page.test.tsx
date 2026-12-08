import { describe, expect, it } from "vite-plus/test";
import { page } from "vite-plus/test/browser";

import { renderRoutes, stubApi } from "#/lib/test-utils.tsx";
import type { ErrorBody } from "#/lib/test-utils.tsx";
import { FriendsPage } from "#/modules/friends/friends-page.tsx";
import { ALICE } from "#/modules/friends/test-utils.tsx";

interface FriendJson {
  readonly displayName: string;
  readonly friendsSince: string;
  readonly handle: string;
  readonly id: string;
  readonly pictureUrl: string | null;
}

const alice: FriendJson = {
  ...ALICE,
  friendsSince: "2026-11-30T10:00:00.000Z",
  pictureUrl: "/pictures/0123abcd.webp",
};

const bob: FriendJson = {
  displayName: "Bob",
  friendsSince: "2026-10-01T10:00:00.000Z",
  handle: "bob",
  id: "0196f0c4-0000-7000-8000-000000000b0b",
  pictureUrl: null,
};

const profilePictureOf = (name: string) =>
  page
    .getByRole("link", { name: new RegExp(name, "u") })
    .element()
    .querySelector('img[src^="/pictures/"]');

const serve = (body: readonly FriendJson[] | ErrorBody, status = 200) =>
  stubApi(() => ({ body, status }));

const renderPage = async () =>
  await renderRoutes(
    {
      "/friends": FriendsPage,
      "/friends/circles": () => <p>Circles page</p>,
      "/friends/search": () => <p>Search page</p>,
    },
    { at: "/friends" }
  );

describe("the Friends page", () => {
  it("links to the User's Circles", async () => {
    serve([]);

    await renderPage();
    await page.getByRole("link", { name: "Circles" }).click();

    await expect.element(page.getByText("Circles page")).toBeVisible();
  });

  it("links to User search", async () => {
    serve([]);

    await renderPage();
    await page.getByRole("link", { name: "Search" }).click();

    await expect.element(page.getByText("Search page")).toBeVisible();
  });

  it("lists the Friends in the server's order, each with its Handle and date, opening their Wishlists", async () => {
    serve([alice, bob]);

    await renderPage();

    await expect
      .element(page.getByRole("link", { name: /Alice/u }))
      .toHaveTextContent("Alice@aliceFriends since Nov 30, 2026");
    await expect
      .element(page.getByRole("link", { name: /Alice/u }))
      .toHaveAttribute("href", "/friends/alice");
    await expect
      .element(page.getByRole("link", { name: /Bob/u }))
      .toHaveTextContent("Bob@bobFriends since Oct 1, 2026");
  });

  it("shows each Friend's Profile picture, the generated one without", async () => {
    serve([alice, bob]);

    await renderPage();

    await expect
      .element(page.getByRole("link", { name: /Bob/u }))
      .toBeVisible();
    expect(profilePictureOf("Alice")).toHaveAttribute(
      "src",
      "/pictures/0123abcd.webp"
    );
    expect(profilePictureOf("Bob")).toBeNull();
  });

  it("says the User has no Friend yet, with no error", async () => {
    serve([]);

    await renderPage();

    await expect.element(page.getByText("No Friends yet")).toBeVisible();
    await expect.element(page.getByRole("alert")).not.toBeInTheDocument();
  });

  it("offers to try again when the load fails", async () => {
    serve({ message: "boom" }, 500);

    await renderPage();

    await expect
      .element(page.getByText("Could not load your Friends."))
      .toBeVisible();
    await expect
      .element(page.getByRole("button", { name: "Try again" }))
      .toBeVisible();
  });
});
