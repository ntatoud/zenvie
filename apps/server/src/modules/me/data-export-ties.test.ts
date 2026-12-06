import { DateTime, Layer, Schema } from "effect";
import { HttpRouter } from "effect/http";
import { afterAll, beforeAll, describe, expect, it } from "vite-plus/test";

import { DataExport } from "@zenvie/contracts/auth/data-export";

import { AppLayer } from "#/app.ts";
import {
  apiRequest,
  befriendUsers,
  lazyWebHandler,
  signUpUser,
  TEST_APP_URL,
  TEST_PASSWORD,
  TestDatabase,
  TestEnv,
  TestEmails,
} from "#/modules/testing/index.ts";
import type { ApiBody, TestUser } from "#/modules/testing/index.ts";

const decodeExport = Schema.decodeUnknownSync(Schema.toCodecJson(DataExport));

const decodeId = Schema.decodeUnknownSync(Schema.Struct({ id: Schema.String }));

const decodeToken = Schema.decodeUnknownSync(
  Schema.Struct({ token: Schema.String })
);

const JsonObject = Schema.Record(Schema.String, Schema.Unknown);

/** The sections as sent, every key kept, to see that no other field slips in. */
const decodeRawSections = Schema.decodeUnknownSync(
  Schema.Struct({
    friends: Schema.Array(JsonObject),
    reservations: Schema.Array(JsonObject),
    secretWishes: Schema.Array(JsonObject),
  })
);

const { handler, dispose } = lazyWebHandler(() =>
  HttpRouter.toWebHandler(
    AppLayer.pipe(Layer.provide([TestDatabase, TestEnv, TestEmails])),
    { disableLogger: true }
  )
);

/** Sends a call as `user` that must answer `status`. */
const send = async (
  user: TestUser,
  method: "DELETE" | "GET" | "POST",
  path: string,
  status: number,
  body?: ApiBody
): Promise<Response> => {
  const response = await handler(apiRequest(method, path, user.cookie, body));

  expect(response.status, `${method} ${path}`).toBe(status);

  return response;
};

const idOf = async (
  user: TestUser,
  path: string,
  body: ApiBody
): Promise<string> => {
  const response = await send(user, "POST", path, 201, body);

  return decodeId(await response.json()).id;
};

const wishFields = (title: string) => ({
  imageUrl: null,
  note: null,
  price: null,
  title,
  url: null,
});

const exportOf = async (user: TestUser) => {
  const response = await send(user, "POST", "/me/export", 200, {
    password: TEST_PASSWORD,
  });

  return decodeExport(await response.json());
};

const keysOf = (value: typeof JsonObject.Type) => Object.keys(value).toSorted();

const millis = DateTime.toEpochMillis;

describe("exporting one's Friends, Invite link, Reservations and Secret Wishes", () => {
  // Ana is Friends with Bo and Cy, who are Friends too. On Bo's Wishlist she
  // reserved a Kite, an archived Ball and a deleted Book, and added two Secret
  // Wishes: a Watch Cy reserved and a Scarf she deleted.
  let ana: TestUser;
  let bo: TestUser;
  let cy: TestUser;
  let startedAt = 0;
  let exported: typeof DataExport.Type;
  let raw: ReturnType<typeof decodeRawSections>;
  let anaToken = "";

  beforeAll(async () => {
    startedAt = Date.now();
    ana = await signUpUser(handler, "anais", "Anais Lima");
    bo = await signUpUser(handler, "boris", "Bo Berg");
    cy = await signUpUser(handler, "cyrus", "Cy Park");
    await befriendUsers(handler, bo, ana);
    await befriendUsers(handler, ana, cy);
    await befriendUsers(handler, bo, cy);

    const link = await send(ana, "GET", "/friends/invite-link", 200);

    anaToken = decodeToken(await link.json()).token;

    const wishlistId = await idOf(bo, "/wishlists", {
      audience: { kind: "all-friends" },
      currency: "EUR",
      name: "Birthday",
    });

    const wishOf = async (title: string) =>
      await idOf(bo, `/wishlists/${wishlistId}/wishes`, wishFields(title));

    const [kite, ball, book] = await Promise.all(
      ["Kite", "Ball", "Book"].map(wishOf)
    );

    await send(ana, "POST", `/wishes/${kite}/reservation`, 201, {
      comment: "Shared with Cy",
    });
    await send(ana, "POST", `/wishes/${ball}/reservation`, 201, {
      comment: null,
    });
    await send(ana, "POST", `/wishes/${book}/reservation`, 201, {
      comment: null,
    });
    await send(bo, "POST", `/wishes/${ball}/archive`, 200, {
      reason: "Received",
    });
    await send(bo, "DELETE", `/wishes/${book}`, 204);

    const secretPath = `/friends/boris/wishlists/${wishlistId}/secret-wishes`;

    const watch = await idOf(ana, secretPath, {
      ...wishFields("Watch"),
      note: "He keeps checking the time",
      price: 12_000,
      reserve: false,
      url: "https://example.com/watch",
    });

    const scarf = await idOf(ana, secretPath, {
      ...wishFields("Scarf"),
      reserve: false,
    });

    await send(cy, "POST", `/wishes/${watch}/reservation`, 201, {
      comment: "Cy's own words",
    });
    await send(ana, "DELETE", `/secret-wishes/${scarf}`, 204);

    const response = await handler(
      apiRequest("POST", "/me/export", ana.cookie, {
        password: TEST_PASSWORD,
      })
    );

    const body: unknown = await response.json();

    exported = decodeExport(body);
    raw = decodeRawSections(body);
  });

  it("holds each Friend's Handle and display name, and since when", () => {
    expect(
      exported.friends.map(({ displayName, handle }) => ({
        displayName,
        handle,
      }))
    ).toStrictEqual([
      { displayName: "Bo Berg", handle: "boris" },
      { displayName: "Cy Park", handle: "cyrus" },
    ]);

    for (const { friendsSince } of exported.friends) {
      expect(millis(friendsSince)).toBeGreaterThanOrEqual(startedAt - 1000);
      expect(millis(friendsSince)).toBeLessThanOrEqual(Date.now());
    }
  });

  it("holds the User's current Invite link", () => {
    expect(exported.inviteLink).toBe(`${TEST_APP_URL}/invite/${anaToken}`);
  });

  it("holds each Reservation the User made, and whether its Wish was archived or deleted since", () => {
    const reservations = exported.reservations.map(
      ({ reservedAt: _, ...reservation }) => reservation
    );

    expect(
      reservations.toSorted((a, b) => a.wishTitle.localeCompare(b.wishTitle))
    ).toStrictEqual([
      {
        archived: true,
        comment: null,
        deleted: false,
        ownerHandle: "boris",
        wishTitle: "Ball",
      },
      {
        archived: false,
        comment: null,
        deleted: true,
        ownerHandle: "boris",
        wishTitle: "Book",
      },
      {
        archived: false,
        comment: "Shared with Cy",
        deleted: false,
        ownerHandle: "boris",
        wishTitle: "Kite",
      },
    ]);

    for (const { reservedAt } of exported.reservations) {
      expect(millis(reservedAt)).toBeGreaterThanOrEqual(startedAt - 1000);
    }
  });

  it("holds each Secret Wish the User added, deleted ones too", () => {
    expect(
      exported.secretWishes.toSorted((a, b) => a.title.localeCompare(b.title))
    ).toStrictEqual([
      {
        currency: "EUR",
        deleted: true,
        note: null,
        ownerHandle: "boris",
        price: null,
        title: "Scarf",
        url: null,
      },
      {
        currency: "EUR",
        deleted: false,
        note: "He keeps checking the time",
        ownerHandle: "boris",
        price: 12_000,
        title: "Watch",
        url: "https://example.com/watch",
      },
    ]);
  });

  it("leaves out another Friend's Reservation on a Secret Wish the User added", () => {
    expect(
      exported.reservations.map(({ wishTitle }) => wishTitle)
    ).not.toContain("Watch");
    expect(JSON.stringify(raw)).not.toMatch(/Cy's own words/u);
  });

  it("holds of other Users only their Handle and display name", () => {
    expect(raw.friends.map(keysOf)).toStrictEqual([
      ["displayName", "friendsSince", "handle"],
      ["displayName", "friendsSince", "handle"],
    ]);
    expect(JSON.stringify(raw)).not.toMatch(
      new RegExp(`${bo.id}|${cy.id}|boris@example|cyrus@example`, "u")
    );
  });
});

describe("exporting one's data before having an Invite link", () => {
  afterAll(dispose);

  it("holds no Invite link, Friend, Reservation or Secret Wish", async () => {
    const dee = await signUpUser(handler, "deena");

    await expect(exportOf(dee)).resolves.toMatchObject({
      friends: [],
      inviteLink: null,
      reservations: [],
      secretWishes: [],
    });
  });
});
