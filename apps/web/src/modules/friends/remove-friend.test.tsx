import { QueryClient } from "@tanstack/react-query";
import { describe, expect, it, vi } from "vite-plus/test";
import { page } from "vite-plus/test/browser";

import { api } from "#/lib/api.ts";
import { renderRoutes, stubApi } from "#/lib/test-utils.tsx";
import type { Answer } from "#/lib/test-utils.tsx";
import { FriendWishlists } from "#/modules/friends/friend-wishlists.tsx";
import { FriendsList } from "#/modules/friends/friends-list.tsx";
import { ALICE } from "#/modules/friends/test-utils.tsx";

vi.setConfig({ testTimeout: 15_000 });

const friends = [{ ...ALICE, friendsSince: "2026-11-30T10:00:00.000Z" }];

/**
 * Answers the reads of the Friends, Alice's Wishlists and the removal count,
 * and every other request with `answer`. Returns the requests other than
 * reads.
 */
const serve = ({
  answer = { status: 204 },
  reservations,
}: {
  readonly answer?: Answer;
  readonly reservations: number;
}) =>
  stubApi(({ method, path }) => {
    if (method !== "GET") {
      return answer;
    }

    if (path === "/api/friends") {
      return { body: friends, status: 200 };
    }

    return {
      body: path.endsWith("/removal")
        ? { reservations }
        : { owner: ALICE, wishlists: [] },
      status: 200,
    };
  });

/** The page at `/`, and the Friends list at `/friends`. */
const renderAt = async (
  component: () => React.ReactNode,
  client = new QueryClient()
) =>
  await renderRoutes(
    { "/": component, "/friends": () => <p>Friends page</p> },
    { client, toasts: true }
  );

const openRemoval = async () => {
  await page.getByRole("button", { name: "Actions for Alice" }).click();
  await page.getByRole("menuitem", { name: "Remove Friend" }).click();
};

const dialog = () => page.getByRole("alertdialog");

/** The lines of the warning, one per kind of Reservation cancelled. */
const cancelledLines = () =>
  dialog()
    .getByRole("listitem")
    .elements()
    .map(({ textContent }) => textContent);

describe("removing a Friend, warned by the count", () => {
  it("warns with the count of the User's own Reservations, then removes and leaves the Friend's page", async () => {
    const sent = serve({ reservations: 2 });

    const router = await renderAt(() => <FriendWishlists handle="alice" />);

    await openRemoval();

    await expect
      .element(dialog().getByRole("heading"))
      .toHaveTextContent("Remove Alice from your Friends?");
    await expect
      .element(
        dialog().getByText("You will no longer see each other's Wishlists.")
      )
      .toBeVisible();
    await expect
      .poll(cancelledLines)
      .toStrictEqual([
        "Your 2 Reservations on Alice's Wishlist will be cancelled.",
        "Any Reservation Alice made on your Wishlist will be cancelled.",
      ]);

    await dialog().getByRole("button", { name: "Remove" }).click();

    await expect
      .element(page.getByText("Alice is no longer your Friend."))
      .toBeVisible();
    await expect.element(page.getByText("Friends page")).toBeVisible();
    expect(router.state.location.pathname).toBe("/friends");
    expect(sent).toStrictEqual([
      { method: "DELETE", path: "/api/friends/alice" },
    ]);
  });
});

describe("the warning of removing a Friend", () => {
  it.each([
    [0, ["Any Reservation Alice made on your Wishlist will be cancelled."]],
    [
      1,
      [
        "Your Reservation on Alice's Wishlist will be cancelled.",
        "Any Reservation Alice made on your Wishlist will be cancelled.",
      ],
    ],
  ])(
    "lists what is cancelled for %i Reservation",
    async (reservations, lines) => {
      serve({ reservations });
      await renderAt(() => <FriendWishlists handle="alice" />);

      await openRemoval();

      await expect.poll(cancelledLines).toStrictEqual(lines);
    }
  );
});

describe("removing a Friend, cancelled", () => {
  it("removes nothing when the User cancels", async () => {
    const sent = serve({ reservations: 0 });
    await renderAt(() => <FriendWishlists handle="alice" />);

    await openRemoval();
    await dialog().getByRole("button", { name: "Cancel" }).click();

    await expect.element(dialog()).not.toBeInTheDocument();
    expect(sent).toStrictEqual([]);
  });
});

describe("removing a Friend, reopened or failed", () => {
  it("reads the count again on each opening, never showing the last one", async () => {
    serve({ reservations: 2 });
    await renderAt(() => <FriendWishlists handle="alice" />);

    await openRemoval();
    await expect
      .element(dialog().getByText(/Your 2 Reservations/u))
      .toBeVisible();
    await dialog().getByRole("button", { name: "Cancel" }).click();
    await expect.element(dialog()).not.toBeInTheDocument();

    serve({ reservations: 0 });
    await openRemoval();

    // Right after it opens, before the count comes back.
    expect(document.body.textContent).not.toContain("Your 2 Reservations");
    await expect
      .poll(cancelledLines)
      .toStrictEqual([
        "Any Reservation Alice made on your Wishlist will be cancelled.",
      ]);
  });

  it("stays open with an error when the removal fails", async () => {
    serve({
      answer: { body: { message: "down" }, status: 500 },
      reservations: 0,
    });
    await renderAt(() => <FriendWishlists handle="alice" />);

    await openRemoval();
    await dialog().getByRole("button", { name: "Remove" }).click();

    await expect
      .element(page.getByText("Could not remove Alice. Try again."))
      .toBeVisible();
    await expect.element(dialog()).toBeVisible();
  });

  it("is reachable from the Friends list, which stays where it is", async () => {
    const sent = serve({ reservations: 1 });
    const router = await renderAt(() => <FriendsList />);

    await openRemoval();
    await dialog().getByRole("button", { name: "Remove" }).click();

    await expect
      .element(page.getByText("Alice is no longer your Friend."))
      .toBeVisible();
    expect(router.state.location.pathname).toBe("/");
    expect(sent).toStrictEqual([
      { method: "DELETE", path: "/api/friends/alice" },
    ]);
  });
});

describe("removing a Friend, and the Circles", () => {
  it("reads the Circles again: the server took the Friend out of each", async () => {
    serve({ reservations: 0 });
    const client = new QueryClient();
    client.setQueryData(api.circles.list.key({ type: "query" }), []);
    await renderAt(() => <FriendsList />, client);

    await openRemoval();
    await dialog().getByRole("button", { name: "Remove" }).click();

    await expect
      .element(page.getByText("Alice is no longer your Friend."))
      .toBeVisible();
    expect(
      client.getQueryState(api.circles.list.key({ type: "query" }))
        ?.isInvalidated
    ).toBeTruthy();
  });
});
