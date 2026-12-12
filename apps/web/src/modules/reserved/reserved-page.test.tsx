import { onlineManager, QueryClient } from "@tanstack/react-query";
import { describe, expect, it, onTestFinished } from "vite-plus/test";
import { page } from "vite-plus/test/browser";
import { cleanup } from "vitest-browser-react";

import { closeLocalCopy, openLocalCopy } from "#/lib/local-database.ts";
import {
  calls,
  holdAnswers,
  newDevice,
  renderRoutes,
  requestsSent,
  stubApi,
} from "#/lib/test-utils.tsx";
import type { Answer } from "#/lib/test-utils.tsx";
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
  contribution: null,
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

interface Contribution {
  readonly amount: number | null;
  readonly reserver: { readonly displayName: string; readonly id: string };
}

type Reservation = Omit<
  typeof lamp | typeof tent | typeof kite | typeof scarf,
  "contribution" | "pictureUrl"
> & {
  readonly contribution: Contribution | null;
  readonly pictureUrl: string | null;
};

interface Group {
  readonly owner: typeof ALICE;
  readonly reservations: readonly Reservation[];
}

const serve = (
  reads: readonly (readonly Group[])[],
  change: Answer,
  { loadFails = false }: { readonly loadFails?: boolean } = {}
) => {
  let count = 0;

  return stubApi(({ method }) => {
    if (method !== "GET") {
      count += 1;

      return change;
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
    serve([[]], { status: 500 });

    await renderPage();

    await expect.element(page.getByText("Nothing reserved yet")).toBeVisible();
  });

  it("offers to try again when the load fails", async () => {
    serve([[]], { status: 500 }, { loadFails: true });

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
      { status: 500 }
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
    serve([[{ owner: ALICE, reservations: [lamp] }]], { status: 500 });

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
    serve([[{ owner: ALICE, reservations: [{ ...lamp, pictureUrl }] }]], {
      status: 500,
    });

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

    serve([[{ owner: ALICE, reservations: [lamp, drum] }]], { status: 500 });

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
      { status: 500 }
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
    serve([[{ owner: ALICE, reservations: [tent] }]], { status: 500 });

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
      { status: 204 }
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
    await expect.element(page.getByText("Dismissed.")).toBeVisible();
    expect(calls(await requestsSent(sent, 1))).toStrictEqual([
      `DELETE /api/reservations/${kite.wishId}`,
    ]);
  });

  it("cancels an active Reservation", async () => {
    const sent = serve([[{ owner: ALICE, reservations: [lamp] }], []], {
      status: 204,
    });

    await renderPage();
    await item("A lamp")
      .getByRole("button", { name: "Cancel Reservation" })
      .click();

    await expect.element(page.getByText("Nothing reserved yet")).toBeVisible();
    await expect
      .element(page.getByText("Reservation cancelled."))
      .toBeVisible();
    expect(calls(await requestsSent(sent, 1))).toStrictEqual([
      `DELETE /api/wishes/${lamp.wishId}/reservation`,
    ]);
  });
});

const cup = {
  ...lamp,
  comment: "I'll bring the card",
  contribution: { amount: 1500, reserver: BOB },
  title: "A cup",
  updatedSinceReserved: false,
  wishId: "0196f0c4-0000-7000-8000-000000000c05",
} satisfies Reservation;

describe("the Reserved page, my Contributions", () => {
  it("shows whose Reservation I contribute to, and withdraws my Contribution", async () => {
    const sent = serve([[{ owner: ALICE, reservations: [cup] }], []], {
      status: 204,
    });

    await renderPage();

    await expect
      .element(
        item("A cup").getByText(
          /^You contribute to Bob's Reservation · €15\.00$/u
        )
      )
      .toBeVisible();
    await expect
      .element(item("A cup").getByText("I'll bring the card"))
      .toBeVisible();
    await expect
      .element(
        item("A cup").getByRole("button", { name: "Cancel Reservation" })
      )
      .not.toBeInTheDocument();
    await item("A cup")
      .getByRole("button", { name: "Withdraw contribution" })
      .click();

    await expect.element(page.getByText("Nothing reserved yet")).toBeVisible();
    await expect
      .element(page.getByText("Contribution withdrawn."))
      .toBeVisible();
    expect(calls(await requestsSent(sent, 1))).toStrictEqual([
      `DELETE /api/wishes/${cup.wishId}/contribution`,
    ]);
  });

  it("withdraws a Contribution left on a deleted Wish when I dismiss it", async () => {
    const gone = { ...cup, state: { _tag: "WishDeleted" } };

    const sent = serve([[{ owner: ALICE, reservations: [gone] }], []], {
      status: 204,
    });

    await renderPage();
    await page.getByRole("button", { name: "Dismiss A cup" }).click();

    await expect.element(page.getByText("Nothing reserved yet")).toBeVisible();
    expect(calls(await requestsSent(sent, 1))).toStrictEqual([
      `DELETE /api/wishes/${cup.wishId}/contribution`,
    ]);
  });
});

const goOffline = () => {
  onTestFinished(() => {
    onlineManager.setOnline(true);
  });
  onlineManager.setOnline(false);
};

const editLampComment = async (comment: string) => {
  await item("A lamp").getByRole("button", { name: "Edit comment" }).click();
  await page.getByLabelText("Comment (optional)").fill(comment);
  await page.getByRole("button", { name: "Save" }).click();
};

describe("the Reserved page, changed at once", () => {
  it("shows my new comment before the server answers", async () => {
    const { held } = holdAnswers();
    serve([[{ owner: ALICE, reservations: [lamp] }]], {
      after: held,
      body: { comment: "Alone", wishId: lamp.wishId },
      status: 200,
    });

    await renderPage();
    await editLampComment("Alone");

    await expect.element(item("A lamp").getByText("Alone")).toBeVisible();
  });

  it("puts my comment back when the server fails", async () => {
    serve([[{ owner: ALICE, reservations: [lamp] }]], { status: 500 });

    await renderPage();
    await editLampComment("Alone");

    await expect
      .element(page.getByText("Could not save your comment. Try again."))
      .toBeVisible();
    await expect.element(item("A lamp").getByText("With Sam")).toBeVisible();
  });

  it("takes a cancelled Reservation away before the server answers", async () => {
    const { held } = holdAnswers();
    serve([[{ owner: ALICE, reservations: [lamp] }]], {
      after: held,
      status: 204,
    });

    await renderPage();
    await item("A lamp")
      .getByRole("button", { name: "Cancel Reservation" })
      .click();

    await expect.element(page.getByText("Nothing reserved yet")).toBeVisible();
  });

  it("puts a dismissed Reservation back when the server fails", async () => {
    serve([[{ owner: ALICE, reservations: [kite] }]], { status: 500 });

    await renderPage();
    await page.getByRole("button", { name: "Dismiss A kite" }).click();

    await expect
      .element(page.getByText("Could not dismiss it. Try again."))
      .toBeVisible();
    await expect
      .element(page.getByText("A kite, removed by Alice"))
      .toBeVisible();
  });
});

describe("the Reserved page, offline", () => {
  it("disables editing, cancelling and dismissing, saying why", async () => {
    serve([[{ owner: ALICE, reservations: [lamp, kite] }]], { status: 500 });

    await renderPage();
    await expect.element(item("A lamp")).toBeVisible();
    goOffline();

    const cancel = item("A lamp").getByRole("button", {
      name: "Cancel Reservation",
    });

    await expect
      .element(item("A lamp").getByRole("button", { name: "Edit comment" }))
      .toBeDisabled();
    await expect.element(cancel).toBeDisabled();
    await expect
      .element(page.getByRole("button", { name: "Dismiss A kite" }))
      .toBeDisabled();
    await cancel.click({ force: true });
    await expect
      .element(
        page.getByRole("listitem", {
          name: "You are offline: this needs a connection.",
        })
      )
      .toBeVisible();
  });
});

const ADA = "0196f0c4-0000-7000-8000-0000000000a1";

const openTabs: QueryClient[] = [];

const closeTabs = async () => {
  await cleanup();
  await Promise.all(openTabs.splice(0).map(closeLocalCopy));
};

const openReserved = async (device: string) => {
  const client = new QueryClient({
    defaultOptions: { queries: { retryDelay: 0 } },
  });

  openTabs.push(client);
  onTestFinished(closeTabs);
  await openLocalCopy(client, ADA, { name: device });

  await renderRoutes({ "/": ReservedPage }, { client });
};

describe("the Reserved page kept on the device", () => {
  it("shows my Reservations again while the server is down", async () => {
    let answering = true;
    stubApi(() =>
      answering
        ? { body: [{ owner: ALICE, reservations: [lamp] }], status: 200 }
        : { status: 503 }
    );
    const device = newDevice();

    await openReserved(device);
    await expect.element(item("A lamp")).toBeVisible();
    answering = false;
    await closeTabs();
    await openReserved(device);

    await expect.element(item("A lamp").getByText("With Sam")).toBeVisible();
  });
});
