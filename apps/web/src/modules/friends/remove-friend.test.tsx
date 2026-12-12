import { QueryClient } from "@tanstack/react-query";
import { describe, expect, it } from "vite-plus/test";
import { page } from "vite-plus/test/browser";

import { api } from "#/lib/api.ts";
import {
  holdAnswers,
  renderRoutes,
  requestsSent,
  stubApi,
} from "#/lib/test-utils.tsx";
import type { Answer } from "#/lib/test-utils.tsx";
import { FriendWishlists } from "#/modules/friends/friend-wishlists.tsx";
import { FriendsList } from "#/modules/friends/friends-list.tsx";
import { ALICE } from "#/modules/friends/test-utils.tsx";

const friends = [{ ...ALICE, friendsSince: "2026-11-30T10:00:00.000Z" }];

const serve = ({
  answer = { status: 204 },
  contributions = 0,
  reservations,
}: {
  readonly answer?: Answer;
  readonly contributions?: number;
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
        ? { contributions, reservations }
        : { owner: ALICE, wishlists: [] },
      status: 200,
    };
  });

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
    await expect(requestsSent(sent, 1)).resolves.toStrictEqual([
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

describe("the warning of removing a Friend I contribute to", () => {
  it.each([
    [1, "Your Contribution on Alice's Wishlist will be cancelled."],
    [3, "Your 3 Contributions on Alice's Wishlist will be cancelled."],
  ])(
    "counts my %i Contributions on their Wishlists",
    async (contributions, line) => {
      serve({ contributions, reservations: 1 });
      await renderAt(() => <FriendWishlists handle="alice" />);

      await openRemoval();

      await expect
        .poll(cancelledLines)
        .toStrictEqual([
          "Your Reservation on Alice's Wishlist will be cancelled.",
          line,
          "Any Reservation Alice made on your Wishlist will be cancelled.",
        ]);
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

    expect(document.body.textContent).not.toContain("Your 2 Reservations");
    await expect
      .poll(cancelledLines)
      .toStrictEqual([
        "Any Reservation Alice made on your Wishlist will be cancelled.",
      ]);
  });

  it("stays on the Friend's page, and says so, when the removal fails", async () => {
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
    await expect
      .element(page.getByText("Friends page"))
      .not.toBeInTheDocument();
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
    await expect(requestsSent(sent, 1)).resolves.toStrictEqual([
      { method: "DELETE", path: "/api/friends/alice" },
    ]);
  });
});

const serveHeld = (gate: Promise<undefined>, answer: Answer) => {
  let listed = friends;

  return stubApi(async ({ method, path }) => {
    if (method === "GET") {
      if (path === "/api/friends") {
        return { body: listed, status: 200 };
      }

      return {
        body: path.endsWith("/removal")
          ? { contributions: 0, reservations: 0 }
          : { owner: ALICE, wishlists: [] },
        status: 200,
      };
    }

    await gate;

    if ("status" in answer && answer.status < 500) {
      listed = [];
    }

    return answer;
  });
};

const aliceRow = () => page.getByRole("link", { name: /Alice/u });

const removeAlice = async () => {
  await openRemoval();
  await dialog().getByRole("button", { name: "Remove" }).click();
};

describe("removing a Friend from the Friends list, at once", () => {
  it("takes the Friend out before the server answers", async () => {
    const { held } = holdAnswers();
    serveHeld(held, { status: 204 });
    await renderAt(() => <FriendsList />);

    await removeAlice();

    await expect.element(dialog()).not.toBeInTheDocument();
    await expect.element(aliceRow()).not.toBeInTheDocument();
  });

  it("brings the Friend back and says so when the server refuses", async () => {
    const { answer, held } = holdAnswers();
    serveHeld(held, { body: { message: "down" }, status: 500 });
    await renderAt(() => <FriendsList />);

    await removeAlice();
    await expect.element(aliceRow()).not.toBeInTheDocument();
    answer();

    await expect
      .element(page.getByText("Could not remove Alice. Try again."))
      .toBeVisible();
    await expect.element(aliceRow()).toBeVisible();
  });

  it("counts a Friend already gone as removed", async () => {
    const { answer, held } = holdAnswers();
    serveHeld(held, { body: { _tag: "FriendNotFound" }, status: 404 });
    await renderAt(() => <FriendsList />);

    await removeAlice();
    answer();

    await expect
      .element(page.getByText("Alice is no longer your Friend."))
      .toBeVisible();
    await expect.element(aliceRow()).not.toBeInTheDocument();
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
    await expect
      .poll(
        () =>
          client.getQueryState(api.circles.list.key({ type: "query" }))
            ?.isInvalidated
      )
      .toBeTruthy();
  });
});
