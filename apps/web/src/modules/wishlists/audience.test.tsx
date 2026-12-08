import { Schema } from "effect";
import { describe, expect, it } from "vite-plus/test";
import { page } from "vite-plus/test/browser";

import { SetAudience } from "@zenvie/contracts/wishlists/audience";
import { NewWishlist } from "@zenvie/contracts/wishlists/wishlist";

import {
  holdAnswers,
  bodies,
  renderRoutes,
  requestsSent,
  stubApi,
} from "#/lib/test-utils.tsx";
import { MyWishlistsPage } from "#/modules/wishlists/my-wishlists-page.tsx";
import { WishlistById } from "#/modules/wishlists/wishlist-by-id.tsx";

const decodeNewWishlist = Schema.decodeUnknownSync(NewWishlist);

const decodeSetAudience = Schema.decodeUnknownSync(SetAudience);

type AudienceJson = (typeof SetAudience.Type)["audience"];

const ID = "0196f0c4-0000-7000-8000-00000000000a";

const CREATED_ID = "0196f0c4-0000-7000-8000-00000000000d";

const FAMILY = "0196f0c4-0000-7000-8000-0000000000c1";

const ALEX = "0196f0c4-0000-7000-8000-0000000000f1";

const SAM = "0196f0c4-0000-7000-8000-0000000000f2";

const FAMILY_FRIENDS = [ALEX, SAM];

const readBack = (audience: AudienceJson) =>
  audience.kind === "some"
    ? {
        ...audience,
        friendCount: new Set([
          ...audience.friendIds,
          ...audience.circleIds.flatMap((id) =>
            id === FAMILY ? FAMILY_FRIENDS : []
          ),
        ]).size,
      }
    : audience;

const circles = [
  {
    createdAt: "2026-11-01T10:00:00.000Z",
    friendCount: 2,
    id: FAMILY,
    name: "Family",
  },
];

const friends = [
  {
    displayName: "Alex",
    friendsSince: "2026-11-01T10:00:00.000Z",
    handle: "alex",
    id: ALEX,
    pictureUrl: null,
  },
  {
    displayName: "Sam",
    friendsSince: "2026-11-01T10:00:00.000Z",
    handle: "sam",
    id: SAM,
    pictureUrl: null,
  },
];

const serve = (audience: AudienceJson | null) => {
  let wishlists =
    audience === null
      ? []
      : [
          {
            audience: readBack(audience),
            createdAt: "2026-11-30T10:00:00.000Z",
            currency: "EUR",
            eventDate: null,
            id: ID,
            name: "Birthday",
          },
        ];

  return stubApi(({ body, method, path }) => {
    if (method === "POST" && path === "/api/wishlists") {
      const payload = decodeNewWishlist(body);

      const created = {
        audience: readBack(payload.audience ?? { kind: "all-friends" }),
        createdAt: "2026-12-02T10:00:00.000Z",
        currency: payload.currency,
        eventDate: null,
        id: CREATED_ID,
        name: payload.name,
      };

      wishlists = [...wishlists, created];

      return { body: created, status: 201 };
    }

    if (method === "PUT" && path.endsWith("/audience")) {
      const payload = decodeSetAudience(body);
      wishlists = wishlists.map((wishlist) => ({
        ...wishlist,
        audience: readBack(payload.audience),
      }));

      return { body: wishlists[0], status: 200 };
    }

    if (path === "/api/circles") {
      return { body: circles, status: 200 };
    }

    if (path === "/api/friends") {
      return { body: friends, status: 200 };
    }

    return {
      body:
        path === "/api/wishlists"
          ? wishlists.map((wishlist) => ({
              ...wishlist,
              isPast: false,
              wishCount: 0,
            }))
          : [],
      status: 200,
    };
  });
};

const renderAt = async (at: string) =>
  await renderRoutes(
    { "/": MyWishlistsPage, "/wishlists/$id": () => <WishlistById id={ID} /> },
    { at }
  );

const dialog = () => page.getByRole("dialog");

const chooseAudience = async (kind: string) => {
  await dialog().getByRole("combobox", { name: "Who sees it" }).click();
  await page.getByRole("option", { name: kind }).click();
};

const tick = async (name: string) => {
  await dialog().getByRole("checkbox", { name }).click();
};

const fillCreate = async () => {
  await page.getByRole("button", { name: "Create a Wishlist" }).click();
  await dialog().getByLabelText("Name").fill("Christmas");
};

const submitCreate = async () => {
  await dialog().getByRole("button", { name: "Create" }).click();
};

const openAudience = async () => {
  await page.getByRole("button", { name: "Wishlist menu" }).click();
  await page.getByRole("menuitem", { name: "Who sees it" }).click();
};

const shown = (text: string) => page.getByText(text, { exact: true });

describe("the Audience of a new Wishlist", () => {
  it.each([
    ["All Friends", async () => {}, { kind: "all-friends" }],
    [
      "Only me",
      async () => {
        await chooseAudience("Only me");
      },
      { kind: "only-me" },
    ],
    [
      "Some",
      async () => {
        await chooseAudience("Some");
        await tick("Family");
        await tick("Sam");
      },
      { circleIds: [FAMILY], friendIds: [SAM], kind: "some" },
    ],
  ])("is %s", async (kind, choose, audience) => {
    const sent = serve(null);

    await renderAt("/");
    await fillCreate();
    await choose();
    await expect
      .element(dialog().getByRole("combobox", { name: "Who sees it" }))
      .toHaveTextContent(kind);
    await submitCreate();

    await expect.element(dialog()).not.toBeInTheDocument();
    expect(sent).toHaveLength(1);
    expect(bodies(sent)[0]).toMatchObject({ audience });
  });

  it("lists each Circle with its count and each Friend with their Handle, as a Circle's Friends do", async () => {
    serve(null);

    await renderAt("/");
    await fillCreate();
    await chooseAudience("Some");

    await expect
      .element(dialog().getByRole("checkbox", { name: "Family" }))
      .toHaveAccessibleDescription("2 Friends");
    await expect
      .element(dialog().getByRole("checkbox", { name: "Alex" }))
      .toHaveAccessibleDescription("@alex");
  });

  it("refuses a Some with nobody ticked", async () => {
    const sent = serve(null);

    await renderAt("/");
    await fillCreate();
    await chooseAudience("Some");
    await expect.element(dialog().getByText("Alex")).toBeVisible();
    await submitCreate();

    await expect
      .element(
        dialog().getByText("Pick at least one Circle or Friend.").first()
      )
      .toBeVisible();
    expect(sent).toStrictEqual([]);
  });
});

describe("who sees a Wishlist of mine", () => {
  it("says Only me on its card on My Wishlists", async () => {
    serve({ kind: "only-me" });

    await renderAt("/");

    await expect.element(shown("Only me")).toBeVisible();
  });

  it("sums up a Some on its card, each Friend once though also in a Circle", async () => {
    serve({ circleIds: [FAMILY], friendIds: [ALEX, SAM], kind: "some" });

    await renderAt("/");

    await expect.element(shown("2 Friends")).toBeVisible();
  });

  it("changes from the menu, and the header says so", async () => {
    const sent = serve({ kind: "all-friends" });

    await renderAt(`/wishlists/${ID}`);
    await expect.element(shown("All Friends")).toBeVisible();
    await openAudience();
    await chooseAudience("Only me");
    await dialog().getByRole("button", { name: "Save" }).click();

    await expect.element(shown("Only me")).toBeVisible();
    expect(bodies(sent)).toStrictEqual([{ audience: { kind: "only-me" } }]);
  });

  it("starts from the Some set, and saves what is ticked", async () => {
    const sent = serve({ circleIds: [], friendIds: [ALEX], kind: "some" });

    await renderAt(`/wishlists/${ID}`);
    await expect.element(shown("1 Friend")).toBeVisible();
    await openAudience();
    await expect
      .element(dialog().getByRole("checkbox", { name: "Alex" }))
      .toBeChecked();
    await tick("Family");
    await tick("Alex");
    await dialog().getByRole("button", { name: "Save" }).click();

    await expect.element(shown("2 Friends")).toBeVisible();
    expect(bodies(await requestsSent(sent, 1))).toStrictEqual([
      { audience: { circleIds: [FAMILY], friendIds: [], kind: "some" } },
    ]);
  });
});

describe("the Audience choices, when they fail to load", () => {
  it("disables Try again while it reads them again, then lists them", async () => {
    const { answer, held } = holdAnswers();
    let failing = true;
    stubApi(async ({ path }) => {
      if (path === "/api/wishlists") {
        return { body: [], status: 200 };
      }

      if (failing) {
        return { status: 503 };
      }

      await held;

      return {
        body: path === "/api/circles" ? circles : friends,
        status: 200,
      };
    });

    await renderAt("/");
    await fillCreate();
    await chooseAudience("Some");
    await expect
      .element(page.getByText("Could not load your Circles and Friends."))
      .toBeVisible();
    failing = false;
    const tryAgain = dialog().getByRole("button", { name: "Try again" });
    await tryAgain.click();

    await expect.element(tryAgain).toBeDisabled();
    answer();
    await expect
      .element(dialog().getByRole("checkbox", { name: "Family" }))
      .toBeVisible();
  });
});
