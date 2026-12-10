import { Deferred, Effect } from "effect";
import { describe, expect, it } from "vite-plus/test";
import { page } from "vite-plus/test/browser";

import {
  calls,
  renderRoutes,
  requestsSent,
  stubApi,
} from "#/lib/test-utils.tsx";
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

interface RequestJson {
  readonly displayName: string;
  readonly handle: string;
  readonly id: string;
  readonly pictureUrl: string | null;
  readonly sentAt: string;
}

interface RequestsJson {
  readonly received: readonly RequestJson[];
  readonly sent: readonly RequestJson[];
}

const NO_REQUESTS: RequestsJson = { received: [], sent: [] };

const carla: RequestJson = {
  displayName: "Carla",
  handle: "carla",
  id: "0196f0c4-0000-7000-8000-0000000000ca",
  pictureUrl: null,
  sentAt: "2026-12-01T10:00:00.000Z",
};

const dan: RequestJson = {
  displayName: "Dan",
  handle: "dan",
  id: "0196f0c4-0000-7000-8000-0000000000da",
  pictureUrl: null,
  sentAt: "2026-12-02T10:00:00.000Z",
};

const serve = (
  body: readonly FriendJson[] | ErrorBody,
  status = 200,
  requests = NO_REQUESTS
) =>
  stubApi(({ method, path }) => {
    if (path === "/api/friend-requests") {
      return { body: requests, status: 200 };
    }

    return method === "GET" ? { body, status } : { status: 204 };
  });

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

  describe("with Friend requests", () => {
    it("shows the received ones first, each with Accept and Decline", async () => {
      const sent = serve([alice], 200, { received: [carla], sent: [] });

      await renderPage();

      await expect
        .element(page.getByRole("heading", { name: "Friend requests" }))
        .toBeVisible();
      await expect
        .element(page.getByText("Wants to be your Friend"))
        .toBeVisible();
      await page
        .getByRole("button", { name: "Accept Carla's Friend request" })
        .click();
      await page
        .getByRole("button", { name: "Decline Carla's Friend request" })
        .click();

      await expect
        .poll(async () => calls(await requestsSent(sent, 2)))
        .toStrictEqual([
          "POST /api/friend-requests/carla/accept",
          "POST /api/friend-requests/carla/decline",
        ]);
    });

    it("shows the sent ones as Friend rows marked Pending, opening nothing, with Cancel request in its menu", async () => {
      const sent = serve([alice], 200, { received: [], sent: [dan] });

      await renderPage();

      await expect.element(page.getByText("Pending")).toBeVisible();
      expect(page.getByRole("link", { name: /Dan/u }).query()).toBeNull();
      await page.getByRole("button", { name: "Actions for Dan" }).click();
      await page.getByRole("menuitem", { name: "Cancel request" }).click();

      await expect
        .poll(async () => calls(await requestsSent(sent, 1)))
        .toStrictEqual(["DELETE /api/friend-requests/dan"]);
    });

    it("shows a sent one instead of the empty state", async () => {
      serve([], 200, { received: [], sent: [dan] });

      await renderPage();

      await expect.element(page.getByText("@dan")).toBeVisible();
      await expect
        .element(page.getByText("No Friends yet"))
        .not.toBeInTheDocument();
    });

    it("lists the Friends while the requests still load", async () => {
      const requests = Effect.runSync(Deferred.make<RequestsJson>());

      stubApi(async ({ path }) =>
        path === "/api/friend-requests"
          ? {
              body: await Effect.runPromise(Deferred.await(requests)),
              status: 200,
            }
          : { body: [alice], status: 200 }
      );

      await renderPage();

      await expect
        .element(page.getByRole("link", { name: /Alice/u }))
        .toBeVisible();
      Effect.runSync(Deferred.succeed(requests, NO_REQUESTS));
    });

    it("lists the Friends and offers a retry when the requests fail", async () => {
      stubApi(({ path }) =>
        path === "/api/friend-requests"
          ? { body: { _tag: "Boom" }, status: 500 }
          : { body: [alice], status: 200 }
      );

      await renderPage();

      await expect
        .element(page.getByRole("link", { name: /Alice/u }))
        .toBeVisible();
      await expect
        .element(page.getByText("Could not load your Friend requests."))
        .toBeVisible();
    });

    it("shows no section without a received one", async () => {
      serve([alice]);

      await renderPage();

      await expect
        .element(page.getByRole("link", { name: /Alice/u }))
        .toBeVisible();
      await expect
        .element(page.getByRole("heading", { name: "Friend requests" }))
        .not.toBeInTheDocument();
    });
  });
});
