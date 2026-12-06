import { DateTime, Schema } from "effect";
import { beforeAll, describe, expect, it } from "vite-plus/test";

import { DataExport } from "@zenvie/contracts/auth/data-export";
import { Circle } from "@zenvie/contracts/circles/circle";
import { OwnedWish } from "@zenvie/contracts/wishlists/wish";
import { Wishlist } from "@zenvie/contracts/wishlists/wishlist";

import {
  apiRequest,
  befriendUsers,
  signUpUser,
  TEST_PASSWORD,
  testApp,
} from "#/modules/testing/index.ts";
import type { ApiBody, TestUser } from "#/modules/testing/index.ts";

const decodeExport = Schema.decodeUnknownSync(Schema.toCodecJson(DataExport));
const decodeWishlist = Schema.decodeUnknownSync(Schema.toCodecJson(Wishlist));
const decodeWish = Schema.decodeUnknownSync(Schema.toCodecJson(OwnedWish));
const decodeCircle = Schema.decodeUnknownSync(Schema.toCodecJson(Circle));
const decodeId = Schema.decodeUnknownSync(Schema.Struct({ id: Schema.String }));

/** The User's own sections as sent, every key kept. */
const decodeOwnSections = Schema.decodeUnknownSync(
  Schema.Struct({ circles: Schema.Unknown, wishlists: Schema.Unknown })
);

const handler = testApp();

/** The JSON body of `user`'s call, which must answer `status`. */
const call = async (
  user: TestUser,
  method: "DELETE" | "POST" | "PUT",
  path: string,
  body?: ApiBody,
  status = 200
) => {
  const response = await handler(apiRequest(method, path, user.cookie, body));

  expect(response.status, `${method} ${path}`).toBe(status);

  if (status === 204) {
    return null;
  }

  const json: unknown = await response.json();

  return json;
};

const wishFields = (
  title: string,
  fields: {
    imageUrl?: string;
    note?: string;
    price?: number;
    url?: string;
  } = {}
) => ({
  imageUrl: fields.imageUrl ?? null,
  note: fields.note ?? null,
  price: fields.price ?? null,
  title,
  url: fields.url ?? null,
});

const createWishlist = async (owner: TestUser, body: ApiBody) =>
  decodeWishlist(await call(owner, "POST", "/wishlists", body, 201)).id;

const addWish = async (
  owner: TestUser,
  wishlistId: string,
  wish: ReturnType<typeof wishFields>
) =>
  decodeWish(
    await call(owner, "POST", `/wishlists/${wishlistId}/wishes`, wish, 201)
  ).id;

const createCircle = async (owner: TestUser, name: string) =>
  decodeCircle(await call(owner, "POST", "/circles", { name }, 201)).id;

const exportOf = async (user: TestUser) => {
  const response = await handler(
    apiRequest("POST", "/me/export", user.cookie, {
      password: TEST_PASSWORD,
    })
  );

  expect(response.status).toBe(200);

  const json: unknown = await response.json();

  return json;
};

const millis = (value: DateTime.Utc) => DateTime.toEpochMillis(value);

describe("exporting one's Wishlists and Circles", () => {
  // Nia keeps a Birthday list for her Family Circle and Lou, a Private list
  // for herself, and deleted a Wedding list. Kai, her Friend, reserved one of
  // her Wishes and added a Secret Wish to her Birthday list.
  let nia: TestUser;
  let kai: TestUser;
  let lou: TestUser;
  let body: unknown;
  let startedAt = 0;

  beforeAll(async () => {
    startedAt = Date.now();
    nia = await signUpUser(handler, "nia", "Nia Moss");
    kai = await signUpUser(handler, "kai", "Kai Lee");
    lou = await signUpUser(handler, "lou", "Lou Park");
    await befriendUsers(handler, nia, kai);
    await befriendUsers(handler, nia, lou);

    const family = await createCircle(nia, "Family");
    await createCircle(nia, "Work");
    await call(nia, "PUT", `/circles/${family}/friends/kai`, undefined, 204);

    const birthday = await createWishlist(nia, {
      audience: { circleIds: [family], friendIds: [lou.id], kind: "some" },
      currency: "EUR",
      eventDate: "2027-03-14",
      name: "Birthday",
    });

    await createWishlist(nia, {
      audience: { kind: "only-me" },
      currency: "USD",
      name: "Private",
    });

    const wedding = await createWishlist(nia, {
      currency: "EUR",
      name: "Wedding",
    });

    await addWish(nia, wedding, wishFields("Vase"));
    await call(nia, "DELETE", `/wishlists/${wedding}`, undefined, 204);

    const book = await addWish(
      nia,
      birthday,
      wishFields("Book", {
        imageUrl: "https://example.com/book.png",
        note: "The blue cover",
        price: 2500,
        url: "https://example.com/book",
      })
    );

    const lamp = await addWish(nia, birthday, wishFields("Lamp"));
    const gone = await addWish(nia, birthday, wishFields("Gone"));
    await call(nia, "POST", `/wishes/${lamp}/archive`, { reason: "Received" });
    await call(nia, "DELETE", `/wishes/${gone}`, undefined, 204);

    await call(
      kai,
      "POST",
      `/wishes/${book}/reservation`,
      { comment: "From Kai" },
      201
    );
    decodeId(
      await call(
        kai,
        "POST",
        `/friends/nia/wishlists/${birthday}/secret-wishes`,
        wishFields("Surprise", { note: "Kai's secret" }),
        201
      )
    );

    body = await exportOf(nia);
  });

  it("holds each live Wishlist, oldest first, with its details", () => {
    const { wishlists } = decodeExport(body);

    expect(
      wishlists.map(({ currency, eventDate, name }) => ({
        currency,
        eventDate,
        name,
      }))
    ).toStrictEqual([
      { currency: "EUR", eventDate: "2027-03-14", name: "Birthday" },
      { currency: "USD", eventDate: null, name: "Private" },
    ]);

    for (const { createdAt } of wishlists) {
      expect(millis(createdAt)).toBeGreaterThanOrEqual(startedAt - 1000);
    }
  });

  it("names a Some Audience's Circles by name and Friends by Handle", () => {
    const [birthday, own] = decodeExport(body).wishlists;

    expect(birthday?.audience).toStrictEqual({
      circles: ["Family"],
      friends: [{ displayName: "Lou Park", handle: "lou" }],
      kind: "some",
    });
    expect(own?.audience).toStrictEqual({ kind: "only-me" });
  });

  it("holds each live Wish, an archived one with its reason and when", () => {
    const [birthday, own] = decodeExport(body).wishlists;
    const [book, lamp] = birthday?.wishes ?? [];

    expect(birthday?.wishes.map(({ title }) => title)).toStrictEqual([
      "Book",
      "Lamp",
    ]);
    expect(book).toMatchObject({
      archived: null,
      imageUrl: "https://example.com/book.png",
      note: "The blue cover",
      price: 2500,
      title: "Book",
      url: "https://example.com/book",
    });
    expect(lamp).toMatchObject({
      archived: { reason: "Received" },
      imageUrl: null,
      note: null,
      price: null,
      url: null,
    });

    expect(
      lamp !== undefined &&
        lamp.archived !== null &&
        millis(lamp.archived.archivedAt) >= millis(lamp.createdAt)
    ).toBeTruthy();

    expect(own?.wishes).toStrictEqual([]);
  });

  it("holds each Circle with its members by Handle and display name", () => {
    expect(decodeExport(body).circles).toStrictEqual([
      { members: [{ displayName: "Kai Lee", handle: "kai" }], name: "Family" },
      { members: [], name: "Work" },
    ]);
  });

  it("never holds a Reservation, a Secret Wish, nor anything deleted", () => {
    const text = JSON.stringify(body);

    for (const hidden of [
      "From Kai",
      "Surprise",
      "Kai's secret",
      "Gone",
      "Vase",
      "Wedding",
    ]) {
      expect(text).not.toContain(hidden);
    }

    const { circles, wishlists } = decodeOwnSections(body);

    expect(JSON.stringify({ circles, wishlists })).not.toMatch(
      /reserv|secret|deleted/iu
    );
  });

  it("leaves the Friend's export without the Owner's things", async () => {
    const { circles, wishlists } = decodeExport(await exportOf(kai));

    expect({ circles, wishlists }).toStrictEqual({
      circles: [],
      wishlists: [],
    });
  });
});
