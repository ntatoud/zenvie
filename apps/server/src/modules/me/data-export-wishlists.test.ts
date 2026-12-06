import { DateTime, Schema } from "effect";
import { beforeAll, describe, expect, it } from "vite-plus/test";

import { DataExport } from "@zenvie/contracts/auth/data-export";

import {
  addWish,
  befriendUsers,
  callAs,
  createCircle,
  createWishlist,
  signUpUser,
  TEST_PASSWORD,
  testApp,
} from "#/modules/testing/index.ts";
import type { ApiBody, TestUser } from "#/modules/testing/index.ts";

/** The User's own sections as sent, every key kept. */
const decodeOwnSections = Schema.decodeUnknownSync(
  Schema.Struct({ circles: Schema.Unknown, wishlists: Schema.Unknown })
);

const handler = testApp();

/** `user`'s call, which must answer `status`. */
const call = async (
  user: TestUser,
  method: "DELETE" | "POST" | "PUT",
  path: string,
  body?: ApiBody,
  status = 200
) => {
  const response = await callAs(handler, user, method, path, body);

  expect(response.status, `${method} ${path}`).toBe(status);
};

const exportOf = async (user: TestUser) => {
  const response = await callAs(handler, user, "POST", "/me/export", {
    password: TEST_PASSWORD,
  });

  expect(response.status).toBe(200);

  const json: unknown = await response.json();

  return json;
};

const decodeExport = Schema.decodeUnknownSync(Schema.toCodecJson(DataExport));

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

    const { id: family } = await createCircle(handler, nia, "Family");
    await createCircle(handler, nia, "Work");
    await call(nia, "PUT", `/circles/${family}/friends/kai`, undefined, 204);

    const { id: birthday } = await createWishlist(handler, nia, {
      audience: { circleIds: [family], friendIds: [lou.id], kind: "some" },
      eventDate: "2027-03-14",
    });

    await createWishlist(handler, nia, {
      audience: { kind: "only-me" },
      currency: "USD",
      name: "Private",
    });

    const { id: wedding } = await createWishlist(handler, nia, {
      name: "Wedding",
    });

    await addWish(handler, nia, wedding, { title: "Vase" });
    await call(nia, "DELETE", `/wishlists/${wedding}`, undefined, 204);

    const book = await addWish(handler, nia, birthday, {
      imageUrl: "https://example.com/book.png",
      note: "The blue cover",
      price: 2500,
      title: "Book",
      url: "https://example.com/book",
    });

    const lamp = await addWish(handler, nia, birthday, { title: "Lamp" });
    const gone = await addWish(handler, nia, birthday, { title: "Gone" });
    await call(nia, "POST", `/wishes/${lamp.id}/archive`, {
      reason: "Received",
    });
    await call(nia, "DELETE", `/wishes/${gone.id}`, undefined, 204);

    await call(
      kai,
      "POST",
      `/wishes/${book.id}/reservation`,
      { comment: "From Kai" },
      201
    );
    await call(
      kai,
      "POST",
      `/friends/nia/wishlists/${birthday}/secret-wishes`,
      {
        imageUrl: null,
        note: "Kai's secret",
        price: null,
        title: "Surprise",
        url: null,
      },
      201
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
