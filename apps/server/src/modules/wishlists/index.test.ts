import { Schema } from "effect";
import { describe, expect, it } from "vite-plus/test";

import { ListedWishlist } from "@zenvie/contracts/wishlists/listed-wishlist";
import { Wishlist } from "@zenvie/contracts/wishlists/wishlist";

import {
  bodyOf,
  callAs,
  createWishlist,
  signUpNext,
  statusOf,
  tagOf,
  testApp,
} from "#/modules/testing/index.ts";
import type { ApiBody, TestUser } from "#/modules/testing/index.ts";

const handler = testApp();

type As = TestUser | undefined;

const NO_ID = "0190a0a0-0000-7000-8000-000000000000";

const list = async (user?: As) =>
  await callAs(handler, user, "GET", "/wishlists");

const create = async (user: As, body: ApiBody) =>
  await callAs(handler, user, "POST", "/wishlists", body);

const rename = async (user: As, id: string, name: string) =>
  await callAs(handler, user, "PUT", `/wishlists/${id}/name`, { name });

const changeCurrency = async (user: As, id: string, currency: string) =>
  await callAs(handler, user, "PUT", `/wishlists/${id}/currency`, { currency });

const setEventDate = async (user: As, id: string, eventDate: string | null) =>
  await callAs(handler, user, "PUT", `/wishlists/${id}/event-date`, {
    eventDate,
  });

const remove = async (user: As, id: string) =>
  await callAs(handler, user, "DELETE", `/wishlists/${id}`);

// Each test signs up a User of its own: the limit of Wishlists is per User.
const signUp = async () => await signUpNext(handler, "user");

/** The first of the User's live Wishlists, or `null` when they have none. */
const myWishlist = async (user: TestUser) => {
  const [first] = await bodyOf(Schema.Array(ListedWishlist), list(user));

  return first ?? null;
};

const createOne = async (user: TestUser) => await createWishlist(handler, user);

// The live Wishlists a User may own, written out: a change to the limit is a
// change to these tests too.
const WISHLIST_LIMIT = 20;

/** Creates `count` Wishlists of `user`; the Owner's lock runs them in turn. */
const createMany = async (user: TestUser, count: number) =>
  await Promise.all(
    Array.from({ length: count }, async () => await createOne(user))
  );

describe("/api/wishlists", () => {
  it("answers an empty list when the User has no Wishlist, not an error", async () => {
    const user = await signUp();

    const response = await list(user);

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toStrictEqual([]);
  });

  it("creates a Wishlist with its name trimmed, then answers it as mine", async () => {
    const user = await signUp();

    const created = await bodyOf(
      Wishlist,
      create(user, { currency: "JPY", name: "  Birthday  " }),
      201
    );

    expect(created.name).toBe("Birthday");
    expect(created.currency).toBe("JPY");

    const found = await myWishlist(user);
    expect(found?.id).toBe(created.id);
    expect(found?.name).toBe("Birthday");
  });

  it("creates a 20th live Wishlist, and refuses a 21st with WishlistLimitReached", async () => {
    const user = await signUp();
    await createMany(user, WISHLIST_LIMIT);

    const response = await create(user, {
      currency: "EUR",
      name: "One too many",
    });

    expect(response.status).toBe(409);
    await expect(response.json()).resolves.toStrictEqual({
      _tag: "WishlistLimitReached",
    });
  });

  it("frees a place when the User deletes one of their 20 Wishlists", async () => {
    const user = await signUp();
    const [first] = await createMany(user, WISHLIST_LIMIT);

    await expect(statusOf(remove(user, first?.id ?? ""))).resolves.toBe(204);

    await createOne(user);
  });

  it("lets only one of two racing creates at 19 Wishlists succeed", async () => {
    const user = await signUp();
    await createMany(user, WISHLIST_LIMIT - 1);

    const statuses = await Promise.all([
      statusOf(create(user, { currency: "EUR", name: "Left" })),
      statusOf(create(user, { currency: "EUR", name: "Right" })),
    ]);

    expect(statuses.toSorted((left, right) => left - right)).toStrictEqual([
      201, 409,
    ]);
  });

  it("deletes a Wishlist, which the Owner never sees again, and creates a new one", async () => {
    const user = await signUp();
    const first = await createOne(user);

    await expect(statusOf(remove(user, first.id))).resolves.toBe(204);
    await expect(myWishlist(user)).resolves.toBeNull();
    await expect(statusOf(rename(user, first.id, "Back"))).resolves.toBe(404);

    const second = await createOne(user);
    const found = await myWishlist(user);

    expect(found?.id).toBe(second.id);
  });
});

describe("/api/wishlists, changing one", () => {
  it("renames a Wishlist", async () => {
    const user = await signUp();
    const wishlist = await createOne(user);

    const renamed = await bodyOf(
      Wishlist,
      rename(user, wishlist.id, " Christmas ")
    );

    expect(renamed.name).toBe("Christmas");
    const found = await myWishlist(user);
    expect(found?.name).toBe("Christmas");
  });

  it("changes the currency of a Wishlist", async () => {
    const user = await signUp();
    const wishlist = await createOne(user);

    const changed = await bodyOf(
      Wishlist,
      changeCurrency(user, wishlist.id, "USD")
    );

    expect(changed.currency).toBe("USD");
    const found = await myWishlist(user);
    expect(found?.currency).toBe("USD");
  });
});

describe("/api/wishlists, its event date", () => {
  it("creates a Wishlist with no event date", async () => {
    const user = await signUp();

    const created = await createOne(user);

    expect(created.eventDate).toBeNull();
    const found = await myWishlist(user);
    expect(found?.eventDate).toBeNull();
  });

  it("creates a Wishlist with an event date, and answers it as mine", async () => {
    const user = await signUp();

    const created = await bodyOf(
      Wishlist,
      create(user, {
        currency: "EUR",
        eventDate: "2026-12-25",
        name: "Christmas",
      }),
      201
    );

    expect(created.eventDate).toBe("2026-12-25");
    const found = await myWishlist(user);
    expect(found?.eventDate).toBe("2026-12-25");
  });

  it("sets an event date", async () => {
    const user = await signUp();
    const wishlist = await createOne(user);

    const set = await bodyOf(
      Wishlist,
      setEventDate(user, wishlist.id, "2027-02-28")
    );

    expect(set.eventDate).toBe("2027-02-28");
    await expect(myWishlist(user)).resolves.toMatchObject({
      eventDate: "2027-02-28",
    });
  });

  it("clears an event date", async () => {
    const user = await signUp();
    const wishlist = await createOne(user);
    await setEventDate(user, wishlist.id, "2027-02-28");

    const cleared = await bodyOf(
      Wishlist,
      setEventDate(user, wishlist.id, null)
    );

    expect(cleared.eventDate).toBeNull();
    await expect(myWishlist(user)).resolves.toMatchObject({ eventDate: null });
  });

  it("keeps a Wishlist whose event date has passed, as it was", async () => {
    const user = await signUp();
    const wishlist = await createOne(user);

    await setEventDate(user, wishlist.id, "2001-01-01");

    await expect(myWishlist(user)).resolves.toMatchObject({
      eventDate: "2001-01-01",
      id: wishlist.id,
    });
  });

  const malformed = [
    ["a date and time", "2026-12-25T10:00:00Z"],
    ["a day past the month's end", "2026-02-30"],
    ["the year 0", "0000-01-01"],
    ["a day first", "25/12/2026"],
    ["an empty string", ""],
  ] as const;

  it.each(malformed)("refuses %s on create", async (_case, eventDate) => {
    const user = await signUp();

    await expect(
      statusOf(create(user, { currency: "EUR", eventDate, name: "Birthday" }))
    ).resolves.toBe(400);
    await expect(myWishlist(user)).resolves.toBeNull();
  });

  it.each(malformed)("refuses %s on set", async (_case, eventDate) => {
    const user = await signUp();
    const wishlist = await createOne(user);

    await expect(
      statusOf(setEventDate(user, wishlist.id, eventDate))
    ).resolves.toBe(400);
    await expect(myWishlist(user)).resolves.toMatchObject({ eventDate: null });
  });
});

describe("/api/wishlists, refusing", () => {
  it.each([
    ["an empty name", { currency: "EUR", name: "   " }],
    ["a name over 100 characters", { currency: "EUR", name: "a".repeat(101) }],
    ["an unknown currency", { currency: "ABC", name: "Birthday" }],
    ["a NUL character in the name", { currency: "EUR", name: "a\u0000b" }],
  ])("refuses %s", async (_case, body) => {
    const user = await signUp();

    await expect(statusOf(create(user, body))).resolves.toBe(400);
    await expect(myWishlist(user)).resolves.toBeNull();
  });

  it("accepts a name of 100 characters", async () => {
    const user = await signUp();

    await expect(
      statusOf(create(user, { currency: "EUR", name: "a".repeat(100) }))
    ).resolves.toBe(201);
  });

  it("refuses an id that is not a UUID", async () => {
    const user = await signUp();

    await expect(statusOf(rename(user, "not-a-uuid", "Name"))).resolves.toBe(
      400
    );
  });
});

describe("/api/wishlists, of another User", () => {
  it("does not give another User's Wishlist to read", async () => {
    const owner = await signUp();
    const other = await signUp();
    await createOne(owner);

    await expect(myWishlist(other)).resolves.toBeNull();
  });

  it("does not let another User rename, change or delete a Wishlist", async () => {
    const owner = await signUp();
    const other = await signUp();
    const wishlist = await createOne(owner);

    const responses = await Promise.all([
      rename(other, wishlist.id, "Mine now"),
      changeCurrency(other, wishlist.id, "USD"),
      setEventDate(other, wishlist.id, "2026-12-25"),
      remove(other, wishlist.id),
    ]);

    expect(responses.map(({ status }) => status)).toStrictEqual([
      404, 404, 404, 404,
    ]);
    await expect(Promise.all(responses.map(tagOf))).resolves.toStrictEqual(
      Array.from({ length: 4 }, () => "WishlistNotFound")
    );
    await expect(myWishlist(owner)).resolves.toMatchObject({
      currency: "EUR",
      eventDate: null,
      name: "Birthday",
    });
  });
});

describe("/api/wishlists, without a Session", () => {
  it.each([
    ["read", async () => await list()],
    [
      "create",
      async () =>
        await create(undefined, { currency: "EUR", name: "Birthday" }),
    ],
    ["rename", async () => await rename(undefined, NO_ID, "Name")],
    [
      "change the currency of",
      async () => await changeCurrency(undefined, NO_ID, "USD"),
    ],
    [
      "set the event date of",
      async () => await setEventDate(undefined, NO_ID, "2026-12-25"),
    ],
    ["delete", async () => await remove(undefined, NO_ID)],
  ])("refuses to %s a Wishlist without a Session", async (_action, make) => {
    await expect(statusOf(make())).resolves.toBe(401);
  });
});
