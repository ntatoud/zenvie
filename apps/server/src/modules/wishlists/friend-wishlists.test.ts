import { Effect, Layer, ManagedRuntime, Schema } from "effect";
import { SqlClient } from "effect/sql";
import { afterAll, beforeAll, describe, expect, it } from "vite-plus/test";

import { FriendWishlistList } from "@zenvie/contracts/wishlists/friend-wishlist";

import {
  apiRequest as request,
  befriendUsers,
  signUpUser,
  testApp,
  TestDatabase,
} from "#/modules/testing/index.ts";
import type { TestUser } from "#/modules/testing/index.ts";

const decodeList = Schema.decodeUnknownSync(
  Schema.toCodecJson(FriendWishlistList)
);

const decodeTagged = Schema.decodeUnknownSync(
  Schema.Struct({ _tag: Schema.String })
);

const decodeId = Schema.decodeUnknownSync(Schema.Struct({ id: Schema.String }));

const NO_HANDLE = "nobody_here";

const UNKNOWN_ID = "00000000-0000-7000-8000-000000000000";

const DAY_MS = 86_400_000;

/** Today, shifted by `days`, as `YYYY-MM-DD` in UTC. */
const dayFromToday = (days: number) =>
  new Date(Date.now() + days * DAY_MS)
    .toISOString()
    .slice(0, "YYYY-MM-DD".length);

// One database shared by the app and `insertWishlist`, through one MemoMap.
const memoMap = Layer.makeMemoMapUnsafe();

const database = ManagedRuntime.make(TestDatabase, { memoMap });

const handler = testApp(TestDatabase, { memoMap });

/**
 * Inserts a live Wishlist of `ownerId` straight into the database: a row lets
 * the test choose `created_at`, which the API sets itself.
 */
const insertWishlist = async (
  ownerId: string,
  {
    createdAt,
    deleted = false,
    eventDate,
    name,
  }: {
    readonly createdAt: string;
    readonly deleted?: boolean;
    readonly eventDate: string | null;
    readonly name: string;
  }
) =>
  await database.runPromise(
    Effect.gen(function* insert() {
      const sql = yield* SqlClient.SqlClient;
      const deletedAt = deleted ? createdAt : null;

      const rows = yield* sql`
        INSERT INTO wishlists (owner_id, name, currency, event_date, created_at, deleted_at)
        VALUES (${ownerId}, ${name}, 'EUR', ${eventDate}::date, ${createdAt}::timestamptz, ${deletedAt}::timestamptz)
        RETURNING id
      `;

      return decodeId(rows[0]).id;
    })
  );

const signUp = async (displayName: string) =>
  await signUpUser(handler, displayName.toLowerCase(), displayName);

const get = async (cookie: string | undefined, path: string) =>
  await handler(request("GET", path, cookie));

const listOk = async (cookie: string, handle: string) => {
  const response = await get(cookie, `/friends/${handle}/wishlists`);

  expect(response.status).toBe(200);

  return decodeList(await response.json());
};

/** The status and error tag of a read. */
const answerTo = async (cookie: string, path: string) => {
  const response = await get(cookie, path);
  const { _tag: tag } = decodeTagged(await response.json());

  return { status: response.status, tag };
};

const NOT_FOUND = { status: 404, tag: "FriendNotFound" };

let alice: TestUser = { cookie: "", email: "", handle: "", id: "" };
let bob: TestUser = { cookie: "", email: "", handle: "", id: "" };
let carol: TestUser = { cookie: "", email: "", handle: "", id: "" };

let wishlists = {
  deleted: "",
  pastLong: "",
  pastRecent: "",
  today: "",
  undatedNew: "",
  undatedOld: "",
  upcoming: "",
};

const setUp = async () => {
  alice = await signUp("Alice");
  bob = await signUp("Bob");
  carol = await signUp("Carol");
  await befriendUsers(handler, alice, bob);
  await befriendUsers(handler, carol, bob);

  const insert = async (
    name: string,
    eventDate: string | null,
    createdAt: string
  ) => await insertWishlist(alice.id, { createdAt, eventDate, name });

  // Inserted out of order, so an order by insertion would fail.
  wishlists = {
    deleted: await insertWishlist(alice.id, {
      createdAt: "2026-01-07T00:00:00Z",
      deleted: true,
      eventDate: dayFromToday(1),
      name: "Deleted",
    }),
    pastLong: await insert(
      "Long past",
      dayFromToday(-30),
      "2026-01-01T00:00:00Z"
    ),
    pastRecent: await insert(
      "Recent past",
      dayFromToday(-1),
      "2026-01-04T00:00:00Z"
    ),
    today: await insert("Today", dayFromToday(0), "2026-01-06T00:00:00Z"),
    undatedNew: await insert("New undated", null, "2026-01-05T00:00:00Z"),
    undatedOld: await insert("Old undated", null, "2026-01-02T00:00:00Z"),
    upcoming: await insert(
      "Upcoming",
      dayFromToday(20),
      "2026-01-03T00:00:00Z"
    ),
  };
};

describe("/api/friends/:handle/wishlists", () => {
  beforeAll(setUp);

  it("gives a Friend the Owner and their live Wishlists: upcoming soonest first, undated newest first, past most recent first", async () => {
    const { owner, wishlists: listed } = await listOk(bob.cookie, alice.handle);

    expect(owner).toStrictEqual({
      displayName: "Alice",
      handle: "alice",
      id: alice.id,
      pictureHash: null,
    });
    expect(listed.map(({ id }) => id)).toStrictEqual([
      wishlists.today,
      wishlists.upcoming,
      wishlists.undatedNew,
      wishlists.undatedOld,
      wishlists.pastRecent,
      wishlists.pastLong,
    ]);
    expect(listed.map(({ isPast }) => isPast)).toStrictEqual([
      false,
      false,
      false,
      false,
      true,
      true,
    ]);
    expect(listed[1]).toStrictEqual({
      currency: "EUR",
      eventDate: dayFromToday(20),
      id: wishlists.upcoming,
      isPast: false,
      name: "Upcoming",
      sharedWithAllFriends: true,
      wishCount: 0,
    });
  });

  it("answers an empty list for a Friend with no live Wishlist", async () => {
    const seen = await listOk(alice.cookie, bob.handle);

    expect(seen).toStrictEqual({
      owner: {
        displayName: "Bob",
        handle: "bob",
        id: bob.id,
        pictureHash: null,
      },
      wishlists: [],
    });
  });

  it("reads a Handle in any letter case", async () => {
    const seen = await listOk(bob.cookie, "ALICE");

    expect(seen.owner.id).toBe(alice.id);
  });

  it("answers the same 404 to a stranger, to the Owner, and for an unknown Handle", async () => {
    await expect(
      answerTo(carol.cookie, `/friends/${alice.handle}/wishlists`)
    ).resolves.toStrictEqual(NOT_FOUND);
    await expect(
      answerTo(alice.cookie, `/friends/${alice.handle}/wishlists`)
    ).resolves.toStrictEqual(NOT_FOUND);
    await expect(
      answerTo(bob.cookie, `/friends/${NO_HANDLE}/wishlists`)
    ).resolves.toStrictEqual(NOT_FOUND);
  });

  it("answers 401 without a Session", async () => {
    const response = await get(undefined, `/friends/${alice.handle}/wishlists`);

    expect(response.status).toBe(401);
  });
});

describe("/api/friends/:handle/wishlists/:id", () => {
  afterAll(async () => {
    await database.dispose();
  });

  // Who may read, and a deleted Wishlist, are pinned in friend-wishlist.test.ts.
  it("answers the same 404 for an unknown Wishlist and for another Owner's", async () => {
    const carolWishlist = await insertWishlist(carol.id, {
      createdAt: "2026-01-01T00:00:00Z",
      eventDate: null,
      name: "Carol's",
    });

    const answers = await Promise.all(
      [UNKNOWN_ID, carolWishlist].map(
        async (id) =>
          await answerTo(bob.cookie, `/friends/${alice.handle}/wishlists/${id}`)
      )
    );

    expect(answers).toStrictEqual([NOT_FOUND, NOT_FOUND]);
  });
});
