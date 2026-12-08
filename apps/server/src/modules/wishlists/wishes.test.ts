import { Effect, Layer, ManagedRuntime, Schema } from "effect";
import { SqlClient } from "effect/sql";
import {
  afterAll,
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vite-plus/test";

import { OwnedWish } from "@zenvie/contracts/wishlists/wish";

import {
  addWish,
  bodyOf,
  callAs,
  createWishlist,
  signUpNext,
  statusOf,
  tagOf,
  testApp,
  TestDatabase,
} from "#/test/harness.ts";
import type { ApiBody, TestUser } from "#/test/harness.ts";

const memoMap = Layer.makeMemoMapUnsafe();

const handler = testApp(TestDatabase, { memoMap });

const database = ManagedRuntime.make(TestDatabase, { memoMap });

const storedImageAddressOf = async (wishId: string) =>
  await database.runPromise(
    Effect.gen(function* readImageAddress() {
      const sql = yield* SqlClient.SqlClient;

      const [row] = yield* sql<{ readonly address: string | null }>`
        SELECT image_url AS address FROM wishes WHERE id = ${wishId}`;

      return row?.address;
    }).pipe(Effect.orDie)
  );

const NO_ID = "0190a0a0-0000-7000-8000-000000000000";

const list = async (user: TestUser | undefined, wishlistId: string) =>
  await callAs(handler, user, "GET", `/wishlists/${wishlistId}/wishes`);

const add = async (
  user: TestUser | undefined,
  wishlistId: string,
  body: ApiBody
) =>
  await callAs(handler, user, "POST", `/wishlists/${wishlistId}/wishes`, body);

const edit = async (
  user: TestUser | undefined,
  wishId: string,
  body: ApiBody
) => await callAs(handler, user, "PUT", `/wishes/${wishId}`, body);

const remove = async (user: TestUser | undefined, wishId: string) =>
  await callAs(handler, user, "DELETE", `/wishes/${wishId}`);

const bike = {
  note: "The blue one",
  price: 24_999,
  title: "A bike",
  url: "https://example.com/bike",
} satisfies ApiBody;

const book = {
  note: null,
  price: null,
  title: "A book",
  url: null,
} satisfies ApiBody;

const owner = async () => {
  const user = await signUpNext(handler, "owner");
  const wishlist = await createWishlist(handler, user);

  return { user, wishlistId: wishlist.id };
};

const wishesOf = async (user: TestUser, wishlistId: string) =>
  await bodyOf(Schema.Array(OwnedWish), list(user, wishlistId));

const fieldsOf = async (user: TestUser, wishlistId: string) => {
  const [wish] = await bodyOf(
    Schema.Array(Schema.Record(Schema.String, Schema.Unknown)),
    list(user, wishlistId)
  );

  return Object.keys(wish ?? {}).toSorted();
};

const addOne = async (user: TestUser, wishlistId: string, body: ApiBody) =>
  await addWish(handler, user, wishlistId, body);

const editOne = async (user: TestUser, wishId: string, body: ApiBody) =>
  await bodyOf(OwnedWish, edit(user, wishId, body));

const epoch = ({ contentUpdatedAt }: OwnedWish) =>
  contentUpdatedAt.epochMilliseconds;

describe("/api/wishlists/:id/wishes and /api/wishes/:id", () => {
  it("answers no Wish for a new Wishlist", async () => {
    const { user, wishlistId } = await owner();

    await expect(wishesOf(user, wishlistId)).resolves.toStrictEqual([]);
  });

  it("adds a Wish with its title, links and note trimmed", async () => {
    const { user, wishlistId } = await owner();

    const added = await addOne(user, wishlistId, {
      note: "  The blue one ",
      price: 24_999,
      title: "  A bike  ",
      url: " https://example.com/bike ",
    });

    expect(added).toMatchObject(bike);
    const [listed] = await wishesOf(user, wishlistId);
    expect(listed?.id).toBe(added.id);
  });

  it("adds a Wish with only a title", async () => {
    const { user, wishlistId } = await owner();

    await expect(addOne(user, wishlistId, book)).resolves.toMatchObject(book);
  });
});

describe("/api/wishlists/:id/wishes, reading Wishes", () => {
  it("gives an OwnedWish no Reservation field", async () => {
    const { user, wishlistId } = await owner();
    await addOne(user, wishlistId, bike);

    await expect(fieldsOf(user, wishlistId)).resolves.toStrictEqual([
      "contentUpdatedAt",
      "createdAt",
      "id",
      "note",
      "pictureUrl",
      "price",
      "title",
      "url",
    ]);
  });

  it("lists the Wishes newest first", async () => {
    const { user, wishlistId } = await owner();

    await addOne(user, wishlistId, { ...book, title: "First" });
    await addOne(user, wishlistId, { ...book, title: "Second" });
    await addOne(user, wishlistId, { ...book, title: "Third" });

    const wishes = await wishesOf(user, wishlistId);

    expect(wishes.map(({ title }) => title)).toStrictEqual([
      "Third",
      "Second",
      "First",
    ]);
  });
});

describe("/api/wishlists/:id/wishes, editing a Wish", () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  afterAll(async () => {
    await database.dispose();
  });

  it("edits a Wish, which moves its contentUpdatedAt", async () => {
    const { user, wishlistId } = await owner();
    const added = await addOne(user, wishlistId, bike);
    vi.setSystemTime(Date.now() + 1000);

    const edited = await editOne(user, added.id, {
      ...bike,
      price: 19_999,
      title: "A red bike",
    });

    expect(edited).toMatchObject({ price: 19_999, title: "A red bike" });
    expect(epoch(edited)).toBeGreaterThan(epoch(added));
    const [listed] = await wishesOf(user, wishlistId);
    expect(listed?.title).toBe("A red bike");
  });

  it("ignores the image address an older client still sends, on an add or an edit", async () => {
    const { user, wishlistId } = await owner();
    const imageUrl = "https://example.com/bike.jpg";
    const added = await addOne(user, wishlistId, { ...bike, imageUrl });

    const edited = await editOne(user, added.id, {
      ...bike,
      imageUrl,
      title: "A red bike",
    });

    expect(edited.title).toBe("A red bike");
    await expect(storedImageAddressOf(added.id)).resolves.toBeNull();
    await expect(fieldsOf(user, wishlistId)).resolves.not.toContain("imageUrl");
  });
});

describe("/api/wishes/:id, edits that change nothing", () => {
  it("edits a Wish to clear its links, price and note", async () => {
    const { user, wishlistId } = await owner();
    const added = await addOne(user, wishlistId, bike);

    const edited = await editOne(user, added.id, { ...book, title: "A bike" });

    expect(edited).toMatchObject({
      note: null,
      price: null,
      url: null,
    });
  });

  it("leaves contentUpdatedAt untouched by an edit that changes no content", async () => {
    const { user, wishlistId } = await owner();
    const added = await addOne(user, wishlistId, bike);

    const edited = await editOne(user, added.id, {
      ...bike,
      title: ` ${bike.title} `,
      url: ` ${bike.url}`,
    });

    expect(edited.contentUpdatedAt).toStrictEqual(added.contentUpdatedAt);
  });

  it("deletes a Wish, which the Owner never sees again", async () => {
    const { user, wishlistId } = await owner();
    const kept = await addOne(user, wishlistId, book);
    const deleted = await addOne(user, wishlistId, bike);

    await expect(statusOf(remove(user, deleted.id))).resolves.toBe(204);
    const wishes = await wishesOf(user, wishlistId);
    expect(wishes.map(({ id }) => id)).toStrictEqual([kept.id]);
    await expect(statusOf(edit(user, deleted.id, bike))).resolves.toBe(404);
    await expect(statusOf(remove(user, deleted.id))).resolves.toBe(404);
  });
});

describe("/api/wishes/:id, deleting", () => {
  it("hides the Wishes of a deleted Wishlist", async () => {
    const { user, wishlistId } = await owner();
    const wish = await addOne(user, wishlistId, bike);

    await callAs(handler, user, "DELETE", `/wishlists/${wishlistId}`);

    await expect(
      Promise.all([
        statusOf(list(user, wishlistId)),
        statusOf(edit(user, wish.id, book)),
      ])
    ).resolves.toStrictEqual([404, 404]);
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
    ["a missing title", { note: null, price: null, url: null }],
  ])("refuses %s", async (_case, body) => {
    const { user, wishlistId } = await owner();
    const wish = await addOne(user, wishlistId, book);

    await expect(
      Promise.all([
        statusOf(add(user, wishlistId, body)),
        statusOf(edit(user, wish.id, body)),
      ])
    ).resolves.toStrictEqual([400, 400]);
    await expect(wishesOf(user, wishlistId)).resolves.toStrictEqual([wish]);
  });
});

describe("/api/wishlists/:id/wishes, limits", () => {
  it("accepts the limits: a 200 character title, a 1000 character note, a 2048 character link, a price of 0 and of 99,999,999", async () => {
    const { user, wishlistId } = await owner();

    const statuses = await Promise.all(
      [
        { ...book, title: "a".repeat(200) },
        { ...book, note: "a".repeat(1000) },
        { ...book, url: `http://example.com/${"a".repeat(2029)}` },
        { ...book, price: 0 },
        { ...book, price: 99_999_999 },
      ].map(async (body) => await statusOf(add(user, wishlistId, body)))
    );

    expect(statuses).toStrictEqual([201, 201, 201, 201, 201]);
  });

  it("refuses an id that is not a UUID", async () => {
    const { user } = await owner();

    await expect(
      Promise.all([
        statusOf(list(user, "not-a-uuid")),
        statusOf(edit(user, "not-a-uuid", book)),
      ])
    ).resolves.toStrictEqual([400, 400]);
  });
});

describe("/api/wishes/:id, another User", () => {
  it("does not let another User read, add to, edit or delete these Wishes", async () => {
    const { user, wishlistId } = await owner();
    const other = await owner();
    const wish = await addOne(user, wishlistId, bike);

    const responses = await Promise.all([
      list(other.user, wishlistId),
      add(other.user, wishlistId, book),
      edit(other.user, wish.id, book),
      remove(other.user, wish.id),
    ]);

    expect(responses.map((response) => response.status)).toStrictEqual([
      404, 404, 404, 404,
    ]);
    await expect(Promise.all(responses.map(tagOf))).resolves.toStrictEqual([
      "WishlistNotFound",
      "WishlistNotFound",
      "WishNotFound",
      "WishNotFound",
    ]);
    await expect(wishesOf(user, wishlistId)).resolves.toStrictEqual([wish]);
    await expect(wishesOf(other.user, other.wishlistId)).resolves.toStrictEqual(
      []
    );
  });

  it.each([
    ["list", async () => await list(undefined, NO_ID)],
    ["add", async () => await add(undefined, NO_ID, book)],
    ["edit", async () => await edit(undefined, NO_ID, book)],
    ["delete", async () => await remove(undefined, NO_ID)],
  ])("refuses to %s Wishes without a Session", async (_action, make) => {
    await expect(statusOf(make())).resolves.toBe(401);
  });
});
