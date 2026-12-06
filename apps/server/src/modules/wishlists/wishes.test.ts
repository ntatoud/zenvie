import { setTimeout as sleep } from "node:timers/promises";

import { Schema } from "effect";
import { describe, expect, it } from "vite-plus/test";

import { OwnedWish } from "@zenvie/contracts/wishlists/wish";
import { Wishlist } from "@zenvie/contracts/wishlists/wishlist";

import {
  apiRequest as request,
  cookiesOf,
  signUpRequest,
  testApp,
} from "#/modules/testing/index.ts";
import type { ApiBody } from "#/modules/testing/index.ts";

const decodeWishlist = Schema.decodeUnknownSync(Schema.toCodecJson(Wishlist));

const decodeWish = Schema.decodeUnknownSync(Schema.toCodecJson(OwnedWish));

const decodeWishes = Schema.decodeUnknownSync(
  Schema.toCodecJson(Schema.Array(OwnedWish))
);

const decodeFields = Schema.decodeUnknownSync(
  Schema.Array(Schema.Record(Schema.String, Schema.Unknown))
);

const decodeTagged = Schema.decodeUnknownSync(
  Schema.Struct({ _tag: Schema.String })
);

const NO_ID = "0190a0a0-0000-7000-8000-000000000000";

const list = (cookie: string | undefined, wishlistId: string) =>
  request("GET", `/wishlists/${wishlistId}/wishes`, cookie);

const add = (cookie: string | undefined, wishlistId: string, body: ApiBody) =>
  request("POST", `/wishlists/${wishlistId}/wishes`, cookie, body);

const edit = (cookie: string | undefined, wishId: string, body: ApiBody) =>
  request("PUT", `/wishes/${wishId}`, cookie, body);

const remove = (cookie: string | undefined, wishId: string) =>
  request("DELETE", `/wishes/${wishId}`, cookie);

const bike = {
  imageUrl: "https://example.com/bike.jpg",
  note: "The blue one",
  price: 24_999,
  title: "A bike",
  url: "https://example.com/bike",
} satisfies ApiBody;

const book = {
  imageUrl: null,
  note: null,
  price: null,
  title: "A book",
  url: null,
} satisfies ApiBody;

const handler = testApp();

let users = 0;

// A new User and their Wishlist.
const owner = async () => {
  users += 1;

  const signedUp = await handler(
    signUpRequest({
      displayName: `Owner ${users}`,
      email: `owner${users}@example.com`,
      password: "correct horse battery",
    })
  );

  const session = cookiesOf(signedUp);

  const created = await handler(
    request("POST", "/wishlists", session, {
      currency: "EUR",
      name: "Birthday",
    })
  );

  const wishlist = decodeWishlist(await created.json());

  return { session, wishlistId: wishlist.id };
};

const addOne = async (session: string, wishlistId: string, body: ApiBody) => {
  const response = await handler(add(session, wishlistId, body));

  expect(response.status).toBe(201);

  return decodeWish(await response.json());
};

const wishesOf = async (session: string, wishlistId: string) => {
  const response = await handler(list(session, wishlistId));

  expect(response.status).toBe(200);

  return decodeWishes(await response.json());
};

describe("/api/wishlists/:id/wishes and /api/wishes/:id", () => {
  it("answers no Wish for a new Wishlist", async () => {
    const { session, wishlistId } = await owner();

    await expect(wishesOf(session, wishlistId)).resolves.toStrictEqual([]);
  });

  it("adds a Wish with its title, links and note trimmed", async () => {
    const { session, wishlistId } = await owner();

    const added = await addOne(session, wishlistId, {
      imageUrl: " https://example.com/bike.jpg ",
      note: "  The blue one ",
      price: 24_999,
      title: "  A bike  ",
      url: " https://example.com/bike ",
    });

    expect(added).toMatchObject({
      imageUrl: "https://example.com/bike.jpg",
      note: "The blue one",
      price: 24_999,
      title: "A bike",
      url: "https://example.com/bike",
    });
    const [listed] = await wishesOf(session, wishlistId);
    expect(listed?.id).toBe(added.id);
  });

  it("adds a Wish with only a title", async () => {
    const { session, wishlistId } = await owner();

    const added = await addOne(session, wishlistId, book);

    expect(added).toMatchObject({
      imageUrl: null,
      note: null,
      price: null,
      title: "A book",
      url: null,
    });
  });
});

describe("/api/wishlists/:id/wishes, reading Wishes", () => {
  it("gives an OwnedWish no Reservation field", async () => {
    const { session, wishlistId } = await owner();
    await addOne(session, wishlistId, bike);

    const response = await handler(list(session, wishlistId));
    const [wish] = decodeFields(await response.json());

    expect(Object.keys(wish ?? {}).toSorted()).toStrictEqual([
      "contentUpdatedAt",
      "createdAt",
      "id",
      "imageUrl",
      "note",
      "price",
      "title",
      "url",
    ]);
  });

  it("lists the Wishes newest first", async () => {
    const { session, wishlistId } = await owner();
    await addOne(session, wishlistId, { ...book, title: "First" });
    await addOne(session, wishlistId, { ...book, title: "Second" });
    await addOne(session, wishlistId, { ...book, title: "Third" });

    const wishes = await wishesOf(session, wishlistId);

    expect(wishes.map(({ title }) => title)).toStrictEqual([
      "Third",
      "Second",
      "First",
    ]);
  });
});

describe("/api/wishlists/:id/wishes, editing a Wish", () => {
  it("edits a Wish, which moves its contentUpdatedAt", async () => {
    const { session, wishlistId } = await owner();
    const added = await addOne(session, wishlistId, bike);
    // The timestamps keep milliseconds: the edit comes at least one later.
    await sleep(5);

    const response = await handler(
      edit(session, added.id, { ...bike, price: 19_999, title: "A red bike" })
    );

    expect(response.status).toBe(200);
    const edited = decodeWish(await response.json());
    expect(edited).toMatchObject({ price: 19_999, title: "A red bike" });
    expect(edited.contentUpdatedAt.epochMilliseconds).toBeGreaterThan(
      added.contentUpdatedAt.epochMilliseconds
    );
    const [listed] = await wishesOf(session, wishlistId);
    expect(listed?.title).toBe("A red bike");
  });

  it("moves contentUpdatedAt when only the image changes", async () => {
    const { session, wishlistId } = await owner();
    const added = await addOne(session, wishlistId, bike);
    await sleep(5);

    const response = await handler(
      edit(session, added.id, {
        ...bike,
        imageUrl: "https://example.com/red-bike.jpg",
      })
    );

    const edited = decodeWish(await response.json());
    expect(edited.contentUpdatedAt.epochMilliseconds).toBeGreaterThan(
      added.contentUpdatedAt.epochMilliseconds
    );
  });
});

describe("/api/wishes/:id, edits that change nothing", () => {
  it("edits a Wish to clear its links, price and note", async () => {
    const { session, wishlistId } = await owner();
    const added = await addOne(session, wishlistId, bike);

    const response = await handler(
      edit(session, added.id, { ...book, title: "A bike" })
    );

    const edited = decodeWish(await response.json());
    expect(edited).toMatchObject({
      imageUrl: null,
      note: null,
      price: null,
      url: null,
    });
  });

  it("leaves contentUpdatedAt untouched by an edit that changes no content", async () => {
    const { session, wishlistId } = await owner();
    const added = await addOne(session, wishlistId, bike);

    // Trimmed, the title and link are what they were.
    const response = await handler(
      edit(session, added.id, {
        ...bike,
        title: ` ${bike.title} `,
        url: ` ${bike.url}`,
      })
    );

    expect(response.status).toBe(200);
    const edited = decodeWish(await response.json());
    expect(edited.contentUpdatedAt).toStrictEqual(added.contentUpdatedAt);
  });

  it("deletes a Wish, which the Owner never sees again", async () => {
    const { session, wishlistId } = await owner();
    const kept = await addOne(session, wishlistId, book);
    const deleted = await addOne(session, wishlistId, bike);

    const response = await handler(remove(session, deleted.id));

    expect(response.status).toBe(204);
    const wishes = await wishesOf(session, wishlistId);
    expect(wishes.map(({ id }) => id)).toStrictEqual([kept.id]);
    const again = await handler(edit(session, deleted.id, bike));
    expect(again.status).toBe(404);
    const twice = await handler(remove(session, deleted.id));
    expect(twice.status).toBe(404);
  });
});

describe("/api/wishes/:id, deleting", () => {
  it("hides the Wishes of a deleted Wishlist", async () => {
    const { session, wishlistId } = await owner();
    const wish = await addOne(session, wishlistId, bike);

    await handler(request("DELETE", `/wishlists/${wishlistId}`, session));

    const listed = await handler(list(session, wishlistId));
    const edited = await handler(edit(session, wish.id, book));
    expect([listed.status, edited.status]).toStrictEqual([404, 404]);
  });

  it.each([
    ["an empty title", { ...book, title: "   " }],
    ["a title over 200 characters", { ...book, title: "a".repeat(201) }],
    ["a NUL character in the title", { ...book, title: "a\u0000b" }],
    ["a note over 1000 characters", { ...book, note: "a".repeat(1001) }],
    ["an empty note", { ...book, note: "  " }],
    ["a link that is not http or https", { ...book, url: "ftp://x.com/a" }],
    ["a link that is not a URL", { ...book, url: "bike shop" }],
    [
      "a link over 2048 characters",
      { ...book, url: `https://example.com/${"a".repeat(2029)}` },
    ],
    ["a negative price", { ...book, price: -1 }],
    ["a price over 99,999,999", { ...book, price: 100_000_000 }],
    ["a price that is not whole minor units", { ...book, price: 12.5 }],
    [
      "an image link that is not http or https",
      { ...book, imageUrl: "data:image/png;base64,AA" },
    ],
    [
      "an image link over 2048 characters",
      { ...book, imageUrl: `https://example.com/${"a".repeat(2029)}` },
    ],
    ["a missing title", { imageUrl: null, note: null, price: null, url: null }],
  ])("refuses %s", async (_case, body) => {
    const { session, wishlistId } = await owner();
    const wish = await addOne(session, wishlistId, book);

    const added = await handler(add(session, wishlistId, body));
    const edited = await handler(edit(session, wish.id, body));

    expect([added.status, edited.status]).toStrictEqual([400, 400]);
    const wishes = await wishesOf(session, wishlistId);
    expect(wishes).toStrictEqual([wish]);
  });
});

describe("/api/wishlists/:id/wishes, limits", () => {
  it("accepts the limits: a 200 character title, a 1000 character note, a 2048 character link, a price of 0 and of 99,999,999", async () => {
    const { session, wishlistId } = await owner();

    const statuses = await Promise.all(
      [
        { ...book, title: "a".repeat(200) },
        { ...book, note: "a".repeat(1000) },
        { ...book, url: `http://example.com/${"a".repeat(2029)}` },
        { ...book, price: 0 },
        { ...book, price: 99_999_999 },
      ].map(async (body) => {
        const response = await handler(add(session, wishlistId, body));

        return response.status;
      })
    );

    expect(statuses).toStrictEqual([201, 201, 201, 201, 201]);
  });

  it("refuses an id that is not a UUID", async () => {
    const { session } = await owner();

    const responses = await Promise.all([
      handler(list(session, "not-a-uuid")),
      handler(edit(session, "not-a-uuid", book)),
    ]);

    expect(responses.map(({ status }) => status)).toStrictEqual([400, 400]);
  });
});

describe("/api/wishes/:id, another User", () => {
  it("does not let another User read, add to, edit or delete these Wishes", async () => {
    const { session, wishlistId } = await owner();
    const other = await owner();
    const wish = await addOne(session, wishlistId, bike);

    const responses = await Promise.all([
      handler(list(other.session, wishlistId)),
      handler(add(other.session, wishlistId, book)),
      handler(edit(other.session, wish.id, book)),
      handler(remove(other.session, wish.id)),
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
      { _tag: "WishNotFound" },
      { _tag: "WishNotFound" },
    ]);
    await expect(wishesOf(session, wishlistId)).resolves.toStrictEqual([wish]);
    await expect(
      wishesOf(other.session, other.wishlistId)
    ).resolves.toStrictEqual([]);
  });

  it.each([
    ["list", () => list(undefined, NO_ID)],
    ["add", () => add(undefined, NO_ID, book)],
    ["edit", () => edit(undefined, NO_ID, book)],
    ["delete", () => remove(undefined, NO_ID)],
  ])("refuses to %s Wishes without a Session", async (_action, make) => {
    const response = await handler(make());

    expect(response.status).toBe(401);
  });
});
