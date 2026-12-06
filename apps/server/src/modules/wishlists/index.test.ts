import { Schema } from "effect";
import { describe, expect, it } from "vite-plus/test";

import { ListedWishlist } from "@zenvie/contracts/wishlists/listed-wishlist";
import { Wishlist } from "@zenvie/contracts/wishlists/wishlist";

import {
  apiRequest as request,
  cookiesOf,
  signUpRequest,
  testApp,
} from "#/modules/testing/index.ts";
import type { ApiBody } from "#/modules/testing/index.ts";

const decodeWishlist = Schema.decodeUnknownSync(Schema.toCodecJson(Wishlist));

const decodeTagged = Schema.decodeUnknownSync(
  Schema.Struct({ _tag: Schema.String })
);

const decodeList = Schema.decodeUnknownSync(
  Schema.toCodecJson(Schema.Array(ListedWishlist))
);

const list = (cookie?: string) => request("GET", "/wishlists", cookie);

const create = (cookie: string | undefined, body: ApiBody) =>
  request("POST", "/wishlists", cookie, body);

const rename = (cookie: string | undefined, id: string, name: string) =>
  request("PUT", `/wishlists/${id}/name`, cookie, { name });

const changeCurrency = (
  cookie: string | undefined,
  id: string,
  currency: string
) => request("PUT", `/wishlists/${id}/currency`, cookie, { currency });

const setEventDate = (
  cookie: string | undefined,
  id: string,
  eventDate: string | null
) => request("PUT", `/wishlists/${id}/event-date`, cookie, { eventDate });

const remove = (cookie: string | undefined, id: string) =>
  request("DELETE", `/wishlists/${id}`, cookie);

const handler = testApp();

// Each test signs up a User of its own: the limit of Wishlists is per User.
let users = 0;

const signUp = async (): Promise<string> => {
  users += 1;

  const response = await handler(
    signUpRequest({
      displayName: `User ${users}`,
      email: `user${users}@example.com`,
      password: "correct horse battery",
    })
  );

  return cookiesOf(response);
};

/** The first of the User's live Wishlists, or `null` when they have none. */
const myWishlist = async (session: string) => {
  const response = await handler(list(session));

  return decodeList(await response.json())[0] ?? null;
};

const statusOf = async (pending: Request): Promise<number> => {
  const response = await handler(pending);

  return response.status;
};

const createOne = async (session: string) => {
  const response = await handler(
    create(session, { currency: "EUR", name: "Birthday" })
  );

  expect(response.status).toBe(201);

  return decodeWishlist(await response.json());
};

// The live Wishlists a User may own, written out: a change to the limit is a
// change to these tests too.
const WISHLIST_LIMIT = 20;

/** Creates `count` Wishlists of `session`; the Owner's lock runs them in turn. */
const createMany = async (session: string, count: number) =>
  await Promise.all(
    Array.from({ length: count }, async () => await createOne(session))
  );

describe("/api/wishlists", () => {
  it("answers an empty list when the User has no Wishlist, not an error", async () => {
    const session = await signUp();

    const response = await handler(list(session));

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toStrictEqual([]);
  });

  it("creates a Wishlist with its name trimmed, then answers it as mine", async () => {
    const session = await signUp();

    const response = await handler(
      create(session, { currency: "JPY", name: "  Birthday  " })
    );

    expect(response.status).toBe(201);
    const created = decodeWishlist(await response.json());
    expect(created.name).toBe("Birthday");
    expect(created.currency).toBe("JPY");

    const found = await myWishlist(session);
    expect(found?.id).toBe(created.id);
    expect(found?.name).toBe("Birthday");
  });

  it("creates a 20th live Wishlist, and refuses a 21st with WishlistLimitReached", async () => {
    const session = await signUp();
    await createMany(session, WISHLIST_LIMIT);

    const response = await handler(
      create(session, { currency: "EUR", name: "One too many" })
    );

    expect(response.status).toBe(409);
    await expect(response.json()).resolves.toStrictEqual({
      _tag: "WishlistLimitReached",
    });
  });

  it("frees a place when the User deletes one of their 20 Wishlists", async () => {
    const session = await signUp();
    const [first] = await createMany(session, WISHLIST_LIMIT);

    await expect(statusOf(remove(session, first?.id ?? ""))).resolves.toBe(204);

    await createOne(session);
  });

  it("lets only one of two racing creates at 19 Wishlists succeed", async () => {
    const session = await signUp();
    await createMany(session, WISHLIST_LIMIT - 1);

    const statuses = await Promise.all([
      statusOf(create(session, { currency: "EUR", name: "Left" })),
      statusOf(create(session, { currency: "EUR", name: "Right" })),
    ]);

    expect(statuses.toSorted((left, right) => left - right)).toStrictEqual([
      201, 409,
    ]);
  });

  it("deletes a Wishlist, which the Owner never sees again, and creates a new one", async () => {
    const session = await signUp();
    const first = await createOne(session);

    const deleted = await handler(remove(session, first.id));

    expect(deleted.status).toBe(204);
    await expect(myWishlist(session)).resolves.toBeNull();
    await expect(statusOf(rename(session, first.id, "Back"))).resolves.toBe(
      404
    );

    const second = await createOne(session);
    const found = await myWishlist(session);

    expect(found?.id).toBe(second.id);
  });
});

describe("/api/wishlists, changing one", () => {
  it("renames a Wishlist", async () => {
    const session = await signUp();
    const wishlist = await createOne(session);

    const response = await handler(rename(session, wishlist.id, " Christmas "));

    expect(response.status).toBe(200);
    const renamed = decodeWishlist(await response.json());
    expect(renamed.name).toBe("Christmas");
    const found = await myWishlist(session);
    expect(found?.name).toBe("Christmas");
  });

  it("changes the currency of a Wishlist", async () => {
    const session = await signUp();
    const wishlist = await createOne(session);

    const response = await handler(changeCurrency(session, wishlist.id, "USD"));

    expect(response.status).toBe(200);
    const changed = decodeWishlist(await response.json());
    expect(changed.currency).toBe("USD");
    const found = await myWishlist(session);
    expect(found?.currency).toBe("USD");
  });
});

describe("/api/wishlists, its event date", () => {
  it("creates a Wishlist with no event date", async () => {
    const session = await signUp();

    const created = await createOne(session);

    expect(created.eventDate).toBeNull();
    const found = await myWishlist(session);
    expect(found?.eventDate).toBeNull();
  });

  it("creates a Wishlist with an event date, and answers it as mine", async () => {
    const session = await signUp();

    const response = await handler(
      create(session, {
        currency: "EUR",
        eventDate: "2026-12-25",
        name: "Christmas",
      })
    );

    expect(response.status).toBe(201);
    const created = decodeWishlist(await response.json());
    expect(created.eventDate).toBe("2026-12-25");
    const found = await myWishlist(session);
    expect(found?.eventDate).toBe("2026-12-25");
  });

  it("sets an event date", async () => {
    const session = await signUp();
    const wishlist = await createOne(session);

    const response = await handler(
      setEventDate(session, wishlist.id, "2027-02-28")
    );

    expect(response.status).toBe(200);
    expect(decodeWishlist(await response.json()).eventDate).toBe("2027-02-28");
    await expect(myWishlist(session)).resolves.toMatchObject({
      eventDate: "2027-02-28",
    });
  });

  it("clears an event date", async () => {
    const session = await signUp();
    const wishlist = await createOne(session);
    await handler(setEventDate(session, wishlist.id, "2027-02-28"));

    const response = await handler(setEventDate(session, wishlist.id, null));

    expect(response.status).toBe(200);
    expect(decodeWishlist(await response.json()).eventDate).toBeNull();
    await expect(myWishlist(session)).resolves.toMatchObject({
      eventDate: null,
    });
  });

  it("keeps a Wishlist whose event date has passed, as it was", async () => {
    const session = await signUp();
    const wishlist = await createOne(session);

    await handler(setEventDate(session, wishlist.id, "2001-01-01"));

    await expect(myWishlist(session)).resolves.toMatchObject({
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
    const session = await signUp();

    const response = await handler(
      create(session, { currency: "EUR", eventDate, name: "Birthday" })
    );

    expect(response.status).toBe(400);
    await expect(myWishlist(session)).resolves.toBeNull();
  });

  it.each(malformed)("refuses %s on set", async (_case, eventDate) => {
    const session = await signUp();
    const wishlist = await createOne(session);

    const response = await handler(
      setEventDate(session, wishlist.id, eventDate)
    );

    expect(response.status).toBe(400);
    await expect(myWishlist(session)).resolves.toMatchObject({
      eventDate: null,
    });
  });
});

describe("/api/wishlists, refusing", () => {
  it.each([
    ["an empty name", { currency: "EUR", name: "   " }],
    ["a name over 100 characters", { currency: "EUR", name: "a".repeat(101) }],
    ["an unknown currency", { currency: "ABC", name: "Birthday" }],
    ["a NUL character in the name", { currency: "EUR", name: "a\u0000b" }],
  ])("refuses %s", async (_case, body) => {
    const session = await signUp();

    const response = await handler(create(session, body));

    expect(response.status).toBe(400);
    await expect(myWishlist(session)).resolves.toBeNull();
  });

  it("accepts a name of 100 characters", async () => {
    const session = await signUp();

    const response = await handler(
      create(session, { currency: "EUR", name: "a".repeat(100) })
    );

    expect(response.status).toBe(201);
  });

  it("refuses an id that is not a UUID", async () => {
    const session = await signUp();

    const response = await handler(rename(session, "not-a-uuid", "Name"));

    expect(response.status).toBe(400);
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
      handler(rename(other, wishlist.id, "Mine now")),
      handler(changeCurrency(other, wishlist.id, "USD")),
      handler(setEventDate(other, wishlist.id, "2026-12-25")),
      handler(remove(other, wishlist.id)),
    ]);

    const bodies = await Promise.all(
      responses.map(async (response) => decodeTagged(await response.json()))
    );

    expect(responses.map(({ status }) => status)).toStrictEqual([
      404, 404, 404, 404,
    ]);
    expect(bodies).toStrictEqual([
      { _tag: "WishlistNotFound" },
      { _tag: "WishlistNotFound" },
      { _tag: "WishlistNotFound" },
      { _tag: "WishlistNotFound" },
    ]);

    const unchanged = await myWishlist(owner);
    expect(unchanged).toMatchObject({
      currency: "EUR",
      eventDate: null,
      name: "Birthday",
    });
  });
});

describe("/api/wishlists, without a Session", () => {
  it.each([
    ["read", () => list()],
    ["create", () => create(undefined, { currency: "EUR", name: "Birthday" })],
    [
      "rename",
      () => rename(undefined, "0190a0a0-0000-7000-8000-000000000000", "Name"),
    ],
    [
      "change the currency of",
      () =>
        changeCurrency(
          undefined,
          "0190a0a0-0000-7000-8000-000000000000",
          "USD"
        ),
    ],
    [
      "set the event date of",
      () =>
        setEventDate(
          undefined,
          "0190a0a0-0000-7000-8000-000000000000",
          "2026-12-25"
        ),
    ],
    ["delete", () => remove(undefined, "0190a0a0-0000-7000-8000-000000000000")],
  ])("refuses to %s a Wishlist without a Session", async (_action, make) => {
    const response = await handler(make());

    expect(response.status).toBe(401);
  });
});
