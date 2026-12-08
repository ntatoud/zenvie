import { QueryClient } from "@tanstack/react-query";
import { Deferred, Effect, Schema } from "effect";
import { describe, expect, it, onTestFinished } from "vite-plus/test";
import { page } from "vite-plus/test/browser";

import { Audience } from "@zenvie/contracts/wishlists/audience";

import { api } from "#/lib/api.ts";
import {
  bodies,
  renderRoutes,
  requestsSent,
  stubApi,
} from "#/lib/test-utils.tsx";
import type { SentRequest } from "#/lib/test-utils.tsx";
import { MyWishlistsPage } from "#/modules/wishlists/my-wishlists-page.tsx";
import {
  BIRTHDAY_ID,
  CREATED_ID,
  birthday,
  christmas,
} from "#/modules/wishlists/test-utils.ts";
import { WishlistById } from "#/modules/wishlists/wishlist-by-id.tsx";

const WishlistWrite = Schema.Struct({
  audience: Schema.optionalKey(Audience),
  currency: Schema.optionalKey(Schema.String),
  eventDate: Schema.optionalKey(Schema.NullOr(Schema.String)),
  name: Schema.optionalKey(Schema.String),
});

const decodeWrite = Schema.decodeUnknownSync(WishlistWrite);

const savedWishlist = (written: typeof WishlistWrite.Type, id: string) => ({
  audience: birthday.audience,
  createdAt: birthday.createdAt,
  currency: birthday.currency,
  eventDate: birthday.eventDate,
  id,
  name: birthday.name,
  ...written,
});

const answerWrite = ({ body, method }: SentRequest) => {
  if (method === "DELETE") {
    return { status: 204 };
  }

  return method === "POST"
    ? { body: savedWishlist(decodeWrite(body), CREATED_ID), status: 201 }
    : { body: savedWishlist(decodeWrite(body), BIRTHDAY_ID), status: 200 };
};

const refusal = ({ method }: SentRequest) =>
  method === "POST"
    ? { body: { _tag: "WishlistLimitReached" }, status: 409 }
    : { body: { _tag: "WishlistNotFound" }, status: 404 };

const serve = ({
  listed = () => [birthday, christmas],
  reads,
  refuse = false,
}: {
  readonly listed?: () => readonly object[];
  readonly reads?: SentRequest[];
  readonly refuse?: boolean;
} = {}) => {
  const held = Effect.runSync(Deferred.make<undefined>());

  const answer = () => {
    Effect.runSync(Deferred.succeed(held, undefined));
  };

  const sent = stubApi(
    async (request) => {
      if (request.method === "GET") {
        return {
          body: request.path === "/api/wishlists" ? listed() : [],
          status: 200,
        };
      }

      await Effect.runPromise(Deferred.await(held));

      return refuse ? refusal(request) : answerWrite(request);
    },
    { reads }
  );

  onTestFinished(answer);

  return { answer, sent };
};

const renderAt = async (at: string, client?: QueryClient) =>
  await renderRoutes(
    {
      "/": MyWishlistsPage,
      "/wishlists/$id": () => <WishlistById id={BIRTHDAY_ID} />,
    },
    { at, client, toasts: true }
  );

const readListAgain = async (client: QueryClient) => {
  await client.refetchQueries({ queryKey: api.wishlists.list.key() });
};

const NOT_SHOWN = /Cannot find element|resolve in time/u;

const shownSoon = async (message: string) => {
  await expect.element(page.getByText(message), { timeout: 500 }).toBeVisible();
};

const create = async (name: string) => {
  await page.getByRole("button", { name: "Create a Wishlist" }).click();
  await dialog().getByRole("textbox", { name: "Name" }).fill(name);
  await dialog().getByRole("button", { exact: true, name: "Create" }).click();
};

const heading = () => page.getByRole("heading", { level: 1 });

const dialog = () => page.getByRole("dialog");

const shown = (text: string) => page.getByText(text, { exact: true });

const openMenu = async (item: string) => {
  await expect.element(heading()).toHaveTextContent("Birthday");
  await page.getByRole("button", { name: "Wishlist menu" }).click();
  await page.getByRole("menuitem", { name: item }).click();
};

const rename = async () => {
  await openMenu("Rename");
  await dialog().getByRole("textbox", { name: "Name" }).fill("Party");
  await dialog().getByRole("button", { name: "Rename" }).click();
};

const changeCurrency = async () => {
  await openMenu("Change currency");
  await dialog().getByRole("combobox").click();
  await page.getByRole("option", { name: /USD/u }).click();
  await dialog().getByRole("button", { name: "Change" }).click();
};

const setEventDate = async () => {
  await openMenu("Event date");
  await dialog()
    .getByLabelText("Event date", { exact: true })
    .fill("2999-12-25");
  await dialog().getByRole("button", { name: "Save" }).click();
};

const makeOnlyMe = async () => {
  await openMenu("Who sees it");
  await dialog().getByRole("combobox", { name: "Who sees it" }).click();
  await page.getByRole("option", { name: "Only me" }).click();
  await dialog().getByRole("button", { name: "Save" }).click();
};

const remove = async () => {
  await openMenu("Delete");
  await page
    .getByRole("alertdialog")
    .getByRole("button", { name: "Delete" })
    .click();
};

describe("a change to a Wishlist of mine shows at once", () => {
  it.each([
    ["a new name", rename, "Party", { name: "Party" }],
    ["a new currency", changeCurrency, "USD", { currency: "USD" }],
    [
      "an event date",
      setEventDate,
      "Dec 25, 2999",
      { eventDate: "2999-12-25" },
    ],
    [
      "a new Audience",
      makeOnlyMe,
      "Only me",
      { audience: { kind: "only-me" } },
    ],
  ])(
    "shows %s before the server answers, and keeps it once it does",
    async (_change, change, text, body) => {
      const { answer, sent } = serve();

      await renderAt(`/wishlists/${BIRTHDAY_ID}`);
      await change();

      await expect.element(shown(text).first()).toBeVisible();
      expect(bodies(await requestsSent(sent, 1))).toStrictEqual([body]);

      answer();

      await expect.element(shown(text).first()).toBeVisible();
    }
  );

  it("shows the new name on My Wishlists too, without reading it again", async () => {
    const reads: SentRequest[] = [];
    serve({ reads });

    const router = await renderAt(`/wishlists/${BIRTHDAY_ID}`);
    await rename();
    await router.navigate({ to: "/" });

    await expect
      .element(page.getByRole("link", { name: /Party/u }))
      .toBeVisible();
    expect(reads.filter(({ path }) => path === "/api/wishlists")).toHaveLength(
      1
    );
  });

  it("takes a deleted Wishlist off My Wishlists before the server answers", async () => {
    const { sent } = serve();

    const router = await renderAt(`/wishlists/${BIRTHDAY_ID}`);
    await remove();

    await expect.poll(() => router.state.location.pathname).toBe("/");
    await expect
      .element(page.getByRole("link", { name: /Christmas/u }))
      .toBeVisible();
    await expect
      .element(page.getByRole("link", { name: /Birthday/u }))
      .not.toBeInTheDocument();
    await expect(requestsSent(sent, 1)).resolves.toMatchObject([
      { method: "DELETE", path: `/api/wishlists/${BIRTHDAY_ID}` },
    ]);
  });

  it("lists a created Wishlist before the server answers, then opens it at the server's id", async () => {
    const { answer, sent } = serve();

    const router = await renderAt("/");
    await page.getByRole("button", { name: "Create a Wishlist" }).click();
    await dialog().getByRole("textbox", { name: "Name" }).fill("Housewarming");
    await dialog().getByRole("button", { exact: true, name: "Create" }).click();

    await expect
      .element(page.getByRole("link", { name: /Housewarming/u }))
      .toBeVisible();
    await requestsSent(sent, 1);
    expect(router.state.location.pathname).toBe("/");

    answer();

    await expect
      .poll(() => router.state.location.pathname)
      .toBe(`/wishlists/${CREATED_ID}`);
  });
});

describe("a change confirmed after My Wishlists was read again stays saved", () => {
  it("opens a created Wishlist the list read again already holds", async () => {
    const client = new QueryClient();
    let listed: readonly object[] = [birthday, christmas];
    const { answer, sent } = serve({ listed: () => listed });

    const router = await renderAt("/", client);
    await create("Housewarming");
    await requestsSent(sent, 1);
    listed = [
      ...listed,
      { ...birthday, eventDate: null, id: CREATED_ID, name: "Housewarming" },
    ];
    await readListAgain(client);

    answer();

    await expect
      .poll(() => router.state.location.pathname)
      .toBe(`/wishlists/${CREATED_ID}`);
    await expect(
      shownSoon("Could not create your Wishlist. Try again.")
    ).rejects.toThrow(NOT_SHOWN);
  });

  it.each([
    ["rename", rename, "Could not rename your Wishlist. Try again."],
    ["deletion", remove, "Could not delete your Wishlist. Try again."],
  ])(
    "keeps a %s saved while the list read again no longer holds the Wishlist",
    async (_change, change, message) => {
      const client = new QueryClient();
      let listed: readonly object[] = [birthday, christmas];
      const { answer, sent } = serve({ listed: () => listed });

      await renderAt(`/wishlists/${BIRTHDAY_ID}`, client);
      await change();
      await requestsSent(sent, 1);
      listed = [christmas];
      await readListAgain(client);

      answer();

      await expect(shownSoon(message)).rejects.toThrow(NOT_SHOWN);
    }
  );
});

describe("a change the server refuses is undone, and says why", () => {
  it.each([
    ["rename", rename, "Party", "Could not rename your Wishlist. Try again."],
    [
      "currency change",
      changeCurrency,
      "USD",
      "Could not change the currency. Try again.",
    ],
    [
      "event date",
      setEventDate,
      "Dec 25, 2999",
      "Could not save the event date. Try again.",
    ],
    [
      "Audience change",
      makeOnlyMe,
      "Only me",
      "Could not change who sees your Wishlist. Try again.",
    ],
  ])("undoes a refused %s", async (_change, change, text, message) => {
    const { answer } = serve({ refuse: true });

    await renderAt(`/wishlists/${BIRTHDAY_ID}`);
    await change();
    await expect.element(shown(text).first()).toBeVisible();

    answer();

    await expect.element(page.getByText(message)).toBeVisible();
    await expect.element(shown(text)).not.toBeInTheDocument();
    await expect.element(heading()).toHaveTextContent("Birthday");
  });

  it("brings a Wishlist whose deletion was refused back to My Wishlists", async () => {
    const { answer } = serve({ refuse: true });

    await renderAt(`/wishlists/${BIRTHDAY_ID}`);
    await remove();
    await expect
      .element(page.getByRole("link", { name: /Birthday/u }))
      .not.toBeInTheDocument();

    answer();

    await expect
      .element(page.getByText("Could not delete your Wishlist. Try again."))
      .toBeVisible();
    await expect
      .element(page.getByRole("link", { name: /Birthday/u }))
      .toBeVisible();
  });

  it("takes a created Wishlist back off the list at the limit, says why, and stays on the list", async () => {
    const { answer } = serve({ refuse: true });

    const router = await renderAt("/");
    await page.getByRole("button", { name: "Create a Wishlist" }).click();
    await dialog().getByRole("textbox", { name: "Name" }).fill("One more");
    await dialog().getByRole("button", { exact: true, name: "Create" }).click();
    await expect
      .element(page.getByRole("link", { name: /One more/u }))
      .toBeVisible();

    answer();

    await expect
      .element(
        page.getByText(
          "You already have 20 Wishlists, the most you can own. Delete one to create another."
        )
      )
      .toBeVisible();
    await expect
      .element(page.getByRole("link", { name: /One more/u }))
      .not.toBeInTheDocument();
    expect(router.state.location.pathname).toBe("/");
  });
});
