import { QueryClient } from "@tanstack/react-query";
import { Deferred, Effect, Schema } from "effect";
import { describe, expect, it, onTestFinished } from "vite-plus/test";
import { page } from "vite-plus/test/browser";

import { renderRoutes, requestsSent, stubApi } from "#/lib/test-utils.tsx";
import type { SentRequest } from "#/lib/test-utils.tsx";
import { MyWishlistsPage } from "#/modules/wishlists/my-wishlists-page.tsx";
import {
  ADDED_WISH_ID,
  BIRTHDAY_ID,
  archivedBookWish,
  bikeWish,
  birthday,
} from "#/modules/wishlists/test-utils.ts";
import { WishlistById } from "#/modules/wishlists/wishlist-by-id.tsx";

const {
  archiveReason: _reason,
  archivedAt: _at,
  ...bookWish
} = archivedBookWish;

const WISHES_PATH = `/api/wishlists/${BIRTHDAY_ID}/wishes`;

const read = ({ path }: SentRequest) => {
  if (path === "/api/wishlists") {
    return [{ ...birthday, wishCount: 1 }];
  }

  return path.endsWith("/history") ? [archivedBookWish] : [bikeWish];
};

const bodyOf = (request: SentRequest) =>
  Schema.decodeUnknownSync(Schema.Record(Schema.String, Schema.Unknown))(
    request.body ?? {}
  );

const written = (request: SentRequest) => {
  const { method, path } = request;

  if (path.endsWith("/picture/address")) {
    return { body: { pictureUrl: "/pictures/kite.webp" }, status: 200 };
  }

  if (path.endsWith("/archive")) {
    return method === "POST"
      ? {
          body: {
            ...bikeWish,
            ...bodyOf(request),
            archiveReason: "Received",
            archivedAt: "2026-12-01T10:00:00.000Z",
          },
          status: 200,
        }
      : { body: bookWish, status: 200 };
  }

  if (method === "DELETE") {
    return { status: 204 };
  }

  return method === "POST"
    ? {
        body: { ...bikeWish, ...bodyOf(request), id: ADDED_WISH_ID },
        status: 201,
      }
    : { body: { ...bikeWish, ...bodyOf(request) }, status: 200 };
};

const serve = ({
  holdCounts = false,
  refuse = false,
  reads,
}: {
  readonly holdCounts?: boolean;
  readonly refuse?: boolean;
  readonly reads?: SentRequest[];
} = {}) => {
  const held = Effect.runSync(Deferred.make<undefined>());
  const countsHeld = Effect.runSync(Deferred.make<undefined>());
  let answered = false;

  const answer = () => {
    answered = true;
    Effect.runSync(Deferred.succeed(held, undefined));
  };

  const answerCounts = () => {
    Effect.runSync(Deferred.succeed(countsHeld, undefined));
  };

  const sent = stubApi(
    async (request) => {
      if (request.method === "GET") {
        if (holdCounts && answered && request.path === "/api/wishlists") {
          await Effect.runPromise(Deferred.await(countsHeld));
        }

        return { body: read(request), status: 200 };
      }

      await Effect.runPromise(Deferred.await(held));

      return refuse
        ? { body: { _tag: "WishNotFound" }, status: 404 }
        : written(request);
    },
    { reads }
  );

  onTestFinished(() => {
    answer();
    answerCounts();
  });

  return { answer, answerCounts, sent };
};

const renderAt = async () =>
  await renderRoutes(
    {
      "/": MyWishlistsPage,
      "/wishlists/$id": () => <WishlistById id={BIRTHDAY_ID} />,
    },
    {
      at: `/wishlists/${BIRTHDAY_ID}`,
      client: new QueryClient({
        defaultOptions: { queries: { staleTime: 30_000 } },
      }),
      toasts: true,
    }
  );

const dialog = () => page.getByRole("dialog");

const card = (title: string) =>
  page.getByRole("button", { exact: true, name: title });

const historyTab = () => page.getByRole("tab", { name: "History" });

const wishesTab = () => page.getByRole("tab", { name: "Wishes" });

const restoreButton = () =>
  page.getByRole("button", { name: "Restore A book" });

const detailAction = async (name: string) => {
  await card("A bike").click();
  await dialog().getByRole("button", { exact: true, name }).click();
};

const add = async () => {
  await page.getByRole("button", { name: "Add a Wish" }).first().click();
  await dialog().getByRole("textbox", { name: "Title" }).fill("A kite");
  await dialog().getByRole("button", { exact: true, name: "Add" }).click();
};

const edit = async () => {
  await detailAction("Edit");
  await page.getByRole("textbox", { name: "Title" }).fill("A red bike");
  await page.getByRole("button", { name: "Save" }).click();
};

const remove = async () => {
  await detailAction("Delete");
  await page
    .getByRole("alertdialog")
    .getByRole("button", { name: "Delete" })
    .click();
};

const archive = async () => {
  await detailAction("Archive");
  await dialog().getByRole("button", { name: "I received it" }).click();
};

const restore = async () => {
  await historyTab().click();
  await restoreButton().click();
};

const showsKite = async () => {
  await expect.element(card("A kite")).toBeVisible();
};

const showsRedBike = async () => {
  await expect.element(card("A red bike")).toBeVisible();
};

const bikeGone = async () => {
  await expect.element(card("A bike")).not.toBeInTheDocument();
};

const bikeInHistory = async () => {
  await wishesTab().click();
  await bikeGone();
  await historyTab().click();
  await expect
    .element(page.getByRole("button", { name: "Restore A bike" }))
    .toBeVisible();
};

const bookBackInWishes = async () => {
  await expect.element(restoreButton()).not.toBeInTheDocument();
  await wishesTab().click();
  await expect.element(card("A book")).toBeVisible();
};

describe("a change to a Wish of mine shows at once", () => {
  it.each([
    ["a new Wish", add, showsKite],
    ["an edited Wish", edit, showsRedBike],
    ["a deleted Wish gone", remove, bikeGone],
    ["an archived Wish in History", archive, bikeInHistory],
    ["a restored Wish back among the Wishes", restore, bookBackInWishes],
  ])(
    "shows %s before the server answers, and keeps it once it does",
    async (_change, change, shows) => {
      const { answer, sent } = serve();

      await renderAt();
      await change();

      await shows();
      await expect(requestsSent(sent, 1)).resolves.toHaveLength(1);

      answer();

      await shows();
    }
  );

  it("closes the Wish form on submit, before the server answers", async () => {
    serve();

    await renderAt();
    await add();

    await expect.element(dialog()).not.toBeInTheDocument();
  });

  it("counts a new Wish on My Wishlists before the server answers", async () => {
    serve();

    const router = await renderAt();
    await add();
    await showsKite();
    await router.navigate({ to: "/" });

    await expect
      .element(
        page.getByRole("link", { name: /Birthday/u }).getByText("2 Wishes")
      )
      .toBeVisible();
  });
});

describe("a new Wish, before the server confirms it", () => {
  it("offers no change to a Wish the server has not saved yet", async () => {
    serve();

    await renderAt();
    await add();
    await card("A kite").click();

    await Promise.all(
      ["Edit", "Archive", "Delete"].map(async (action) => {
        await expect
          .element(dialog().getByRole("button", { exact: true, name: action }))
          .toBeDisabled();
      })
    );
  });

  it("keeps the new Wish's detail open once the server saves it, its changes offered", async () => {
    const { answer } = serve();

    await renderAt();
    await add();
    await card("A kite").click();
    answer();

    await expect
      .element(dialog().getByRole("button", { exact: true, name: "Edit" }))
      .toBeEnabled();
    await expect(
      expect
        .element(page.getByRole("dialog", { name: "A kite" }), {
          timeout: 1000,
        })
        .not.toBeInTheDocument()
    ).rejects.toThrow(/Matcher did not succeed|found/u);
  });

  it("shows the saved Wish once, while My Wishlists counts are read again", async () => {
    const reads: SentRequest[] = [];
    const { answer } = serve({ holdCounts: true, reads });

    await renderAt();
    await add();
    await showsKite();
    answer();

    await expect
      .poll(() => reads.filter(({ path }) => path === "/api/wishlists").length)
      .toBe(2);
    await expect.element(card("A kite")).toBeVisible();
    expect(card("A kite").elements()).toHaveLength(1);
  });
});

describe("a Wish edited on one page shows on another", () => {
  it("shows the edited Wish when the Owner comes back, without reading it again", async () => {
    const reads: SentRequest[] = [];
    const { answer } = serve({ reads });

    const router = await renderAt();
    await edit();
    answer();
    await showsRedBike();
    await router.navigate({ to: "/" });
    await expect
      .element(page.getByRole("link", { name: /Birthday/u }))
      .toBeVisible();
    await router.navigate({
      params: { id: BIRTHDAY_ID },
      to: "/wishlists/$id",
    });

    await showsRedBike();
    expect(reads.filter(({ path }) => path === WISHES_PATH)).toHaveLength(1);
  });

  it("shows a Wish archived from the Wishes in History already read, without reading it again", async () => {
    const reads: SentRequest[] = [];
    const { answer } = serve({ reads });

    await renderAt();
    await historyTab().click();
    await expect.element(restoreButton()).toBeVisible();
    await wishesTab().click();
    await archive();
    answer();

    await bikeInHistory();
    expect(reads.filter(({ path }) => path.endsWith("/history"))).toHaveLength(
      1
    );
  });
});

describe("a change to a Wish the server refuses is undone, and says why", () => {
  it.each([
    ["addition", add, "Could not add this Wish. Try again.", "A kite", 0],
    ["edit", edit, "Could not save this Wish. Try again.", "A red bike", 0],
    ["deletion", remove, "Could not delete this Wish. Try again.", "A bike", 1],
    [
      "archive",
      archive,
      "Could not archive this Wish. Try again.",
      "A bike",
      1,
    ],
  ])(
    "undoes a refused %s",
    async (_change, change, message, title, cardsAfter) => {
      const { answer } = serve({ refuse: true });

      await renderAt();
      await change();
      await expect
        .element(page.getByRole("textbox", { name: "Title" }))
        .not.toBeInTheDocument();

      answer();

      await expect.element(page.getByText(message)).toBeVisible();
      await expect.poll(() => card(title).elements().length).toBe(cardsAfter);
    }
  );

  it("undoes a refused restore, the Wish back in History", async () => {
    const { answer } = serve({ refuse: true });

    await renderAt();
    await restore();
    await expect.element(restoreButton()).not.toBeInTheDocument();

    answer();

    await expect
      .element(page.getByText("Could not restore this Wish. Try again."))
      .toBeVisible();
    await expect.element(restoreButton()).toBeVisible();
  });
});

describe("a Wish picture still waits for the server", () => {
  it("keeps the form open until the Wish is saved, then sends the picture to the saved Wish", async () => {
    const { answer, sent } = serve();

    await renderAt();
    await page.getByRole("button", { name: "Add a Wish" }).first().click();
    await dialog().getByRole("textbox", { name: "Title" }).fill("A kite");
    await dialog()
      .getByRole("textbox", { name: "Or its address on the web (optional)" })
      .fill("https://www.example.com/kite.jpg");
    await dialog().getByRole("button", { exact: true, name: "Add" }).click();
    await requestsSent(sent, 1);

    await expect.element(dialog()).toBeVisible();

    answer();

    await expect.element(dialog()).not.toBeInTheDocument();
    await expect
      .poll(() => sent.map(({ method, path }) => `${method} ${path}`))
      .toStrictEqual([
        `POST ${WISHES_PATH}`,
        `PUT /api/wishes/${ADDED_WISH_ID}/picture/address`,
      ]);
  });
});
