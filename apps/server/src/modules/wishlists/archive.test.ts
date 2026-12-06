import { setTimeout as sleep } from "node:timers/promises";

import { Schema } from "effect";
import { describe, expect, it } from "vite-plus/test";

import { ArchivedWish } from "@zenvie/contracts/wishlists/archived-wish";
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

const decodeArchived = Schema.decodeUnknownSync(
  Schema.toCodecJson(ArchivedWish)
);

const decodeHistory = Schema.decodeUnknownSync(
  Schema.toCodecJson(Schema.Array(ArchivedWish))
);

const Fields = Schema.Record(Schema.String, Schema.Unknown);

const decodeFields = Schema.decodeUnknownSync(Fields);

const decodeFieldsList = Schema.decodeUnknownSync(Schema.Array(Fields));

const decodeTagged = Schema.decodeUnknownSync(
  Schema.Struct({ _tag: Schema.String })
);

const NO_ID = "0190a0a0-0000-7000-8000-000000000000";

const archive = (cookie: string | undefined, wishId: string, body: ApiBody) =>
  request("POST", `/wishes/${wishId}/archive`, cookie, body);

const restore = (cookie: string | undefined, wishId: string) =>
  request("DELETE", `/wishes/${wishId}/archive`, cookie);

const history = (cookie: string | undefined, wishlistId: string) =>
  request("GET", `/wishlists/${wishlistId}/history`, cookie);

const book = {
  imageUrl: null,
  note: "The paperback",
  price: 1999,
  title: "A book",
  url: "https://example.com/book",
} satisfies ApiBody;

const handler = testApp();

let users = 0;

// A new User and their Wishlist.
const owner = async () => {
  users += 1;

  const signedUp = await handler(
    signUpRequest({
      displayName: `Archiver ${users}`,
      email: `archiver${users}@example.com`,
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
  const response = await handler(
    request("POST", `/wishlists/${wishlistId}/wishes`, session, body)
  );

  expect(response.status).toBe(201);

  return decodeWish(await response.json());
};

const wishesOf = async (session: string, wishlistId: string) => {
  const response = await handler(
    request("GET", `/wishlists/${wishlistId}/wishes`, session)
  );

  expect(response.status).toBe(200);

  return decodeWishes(await response.json());
};

const historyOf = async (session: string, wishlistId: string) => {
  const response = await handler(history(session, wishlistId));

  expect(response.status).toBe(200);

  return decodeHistory(await response.json());
};

describe("/api/wishes/:id/archive and /api/wishlists/:id/history", () => {
  it("answers an empty History for a new Wishlist", async () => {
    const { session, wishlistId } = await owner();

    await expect(historyOf(session, wishlistId)).resolves.toStrictEqual([]);
  });

  it.each(["Received", "AlreadyHave", "NoLongerWanted"])(
    "archives a Wish with the reason %s: it leaves the Wishes and appears in History",
    async (reason) => {
      const { session, wishlistId } = await owner();

      const kept = await addOne(session, wishlistId, {
        ...book,
        title: "Kept",
      });

      const wish = await addOne(session, wishlistId, book);

      const response = await handler(archive(session, wish.id, { reason }));

      expect(response.status).toBe(200);
      const archived = decodeArchived(await response.json());
      expect(archived).toMatchObject({
        archiveReason: reason,
        id: wish.id,
        note: "The paperback",
        price: 1999,
        title: "A book",
        url: "https://example.com/book",
      });
      expect(archived.archivedAt.epochMilliseconds).toBeGreaterThanOrEqual(
        wish.createdAt.epochMilliseconds
      );
      await expect(wishesOf(session, wishlistId)).resolves.toStrictEqual([
        kept,
      ]);
      await expect(historyOf(session, wishlistId)).resolves.toStrictEqual([
        archived,
      ]);
    }
  );
});

describe("/api/wishes/:id/archive, an archived Wish", () => {
  it("gives an archived Wish no Reservation field", async () => {
    const { session, wishlistId } = await owner();
    const wish = await addOne(session, wishlistId, book);

    const archived = await handler(
      archive(session, wish.id, { reason: "Received" })
    );

    const listed = await handler(history(session, wishlistId));
    const [inHistory] = decodeFieldsList(await listed.json());

    const expected = [
      "archiveReason",
      "archivedAt",
      "contentUpdatedAt",
      "createdAt",
      "id",
      "imageUrl",
      "note",
      "price",
      "title",
      "url",
    ];

    expect(
      Object.keys(decodeFields(await archived.json())).toSorted()
    ).toStrictEqual(expected);
    expect(Object.keys(inHistory ?? {}).toSorted()).toStrictEqual(expected);
  });
});

describe("/api/wishlists/:id/history, listing", () => {
  it("lists History most recently archived first", async () => {
    const { session, wishlistId } = await owner();

    const first = await addOne(session, wishlistId, {
      ...book,
      title: "First",
    });

    const second = await addOne(session, wishlistId, {
      ...book,
      title: "Second",
    });

    // Archived in the other order than added: History follows the archiving.
    await handler(archive(session, second.id, { reason: "Received" }));
    await sleep(5);
    await handler(archive(session, first.id, { reason: "AlreadyHave" }));

    const listed = await historyOf(session, wishlistId);

    expect(
      listed.map(({ title, archiveReason }) => [title, archiveReason])
    ).toStrictEqual([
      ["First", "AlreadyHave"],
      ["Second", "Received"],
    ]);
  });

  it.each([
    ["no reason", {}],
    ["an unknown reason", { reason: "Broken" }],
    ["a reason in the wrong case", { reason: "received" }],
    ["a null reason", { reason: null }],
  ])("refuses to archive with %s", async (_case, body) => {
    const { session, wishlistId } = await owner();
    const wish = await addOne(session, wishlistId, book);

    const response = await handler(archive(session, wish.id, body));

    expect(response.status).toBe(400);
    await expect(wishesOf(session, wishlistId)).resolves.toStrictEqual([wish]);
    await expect(historyOf(session, wishlistId)).resolves.toStrictEqual([]);
  });
});

describe("/api/wishes/:id/archive, restoring", () => {
  it("restores an archived Wish: it leaves History and is back in the Wishes", async () => {
    const { session, wishlistId } = await owner();
    const wish = await addOne(session, wishlistId, book);
    await handler(archive(session, wish.id, { reason: "NoLongerWanted" }));

    const response = await handler(restore(session, wish.id));

    expect(response.status).toBe(200);
    const restored = decodeWish(await response.json());
    expect(restored).toStrictEqual(wish);
    await expect(wishesOf(session, wishlistId)).resolves.toStrictEqual([wish]);
    await expect(historyOf(session, wishlistId)).resolves.toStrictEqual([]);
  });

  it("archives a restored Wish again with a new reason", async () => {
    const { session, wishlistId } = await owner();
    const wish = await addOne(session, wishlistId, book);
    await handler(archive(session, wish.id, { reason: "NoLongerWanted" }));
    await handler(restore(session, wish.id));

    const response = await handler(
      archive(session, wish.id, { reason: "Received" })
    );

    expect(response.status).toBe(200);
    const [listed] = await historyOf(session, wishlistId);
    expect(listed?.archiveReason).toBe("Received");
  });

  it("does not archive a Wish twice, nor restore one that is not archived", async () => {
    const { session, wishlistId } = await owner();
    const wish = await addOne(session, wishlistId, book);
    const live = await addOne(session, wishlistId, { ...book, title: "Live" });
    await handler(archive(session, wish.id, { reason: "Received" }));

    const twice = await handler(
      archive(session, wish.id, { reason: "AlreadyHave" })
    );

    const notArchived = await handler(restore(session, live.id));

    expect([twice.status, notArchived.status]).toStrictEqual([404, 404]);
    const [listed] = await historyOf(session, wishlistId);
    expect(listed?.archiveReason).toBe("Received");
  });
});

describe("/api/wishes/:id/archive, a deleted Wish and another User", () => {
  it("does not archive or restore a deleted Wish", async () => {
    const { session, wishlistId } = await owner();
    const archived = await addOne(session, wishlistId, book);
    const deleted = await addOne(session, wishlistId, book);
    await handler(archive(session, archived.id, { reason: "Received" }));
    await handler(request("DELETE", `/wishes/${archived.id}`, session));
    await handler(request("DELETE", `/wishes/${deleted.id}`, session));

    const responses = await Promise.all([
      handler(restore(session, archived.id)),
      handler(archive(session, deleted.id, { reason: "Received" })),
    ]);

    expect(responses.map(({ status }) => status)).toStrictEqual([404, 404]);
    await expect(historyOf(session, wishlistId)).resolves.toStrictEqual([]);
  });

  it("does not let another User archive, restore or read the History", async () => {
    const { session, wishlistId } = await owner();
    const other = await owner();
    const live = await addOne(session, wishlistId, book);
    const archivedWish = await addOne(session, wishlistId, book);

    const archivedResponse = await handler(
      archive(session, archivedWish.id, { reason: "Received" })
    );

    const archived = decodeArchived(await archivedResponse.json());

    const responses = await Promise.all([
      handler(archive(other.session, live.id, { reason: "AlreadyHave" })),
      handler(restore(other.session, archivedWish.id)),
      handler(history(other.session, wishlistId)),
    ]);

    const bodies = await Promise.all(
      responses.map(async (response) => decodeTagged(await response.json()))
    );

    expect(responses.map(({ status }) => status)).toStrictEqual([
      404, 404, 404,
    ]);
    expect(bodies).toStrictEqual([
      { _tag: "WishNotFound" },
      { _tag: "WishNotFound" },
      { _tag: "WishlistNotFound" },
    ]);
    await expect(wishesOf(session, wishlistId)).resolves.toStrictEqual([live]);
    await expect(historyOf(session, wishlistId)).resolves.toStrictEqual([
      archived,
    ]);
  });
});

describe("/api/wishes/:id/archive, malformed ids and no Session", () => {
  it("refuses an id that is not a UUID", async () => {
    const { session } = await owner();

    const responses = await Promise.all([
      handler(archive(session, "not-a-uuid", { reason: "Received" })),
      handler(restore(session, "not-a-uuid")),
      handler(history(session, "not-a-uuid")),
    ]);

    expect(responses.map(({ status }) => status)).toStrictEqual([
      400, 400, 400,
    ]);
  });

  it.each([
    ["archive", () => archive(undefined, NO_ID, { reason: "Received" })],
    ["restore", () => restore(undefined, NO_ID)],
    ["read the History of", () => history(undefined, NO_ID)],
  ])("refuses to %s Wishes without a Session", async (_action, make) => {
    const response = await handler(make());

    expect(response.status).toBe(401);
  });
});
