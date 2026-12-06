import { Effect, Layer, ManagedRuntime, Schema } from "effect";
import { SqlClient } from "effect/sql";
import { afterAll, describe, expect, it } from "vite-plus/test";

import { ListedWishlist } from "@zenvie/contracts/wishlists/listed-wishlist";

import {
  apiRequest,
  cookiesOf,
  signUpRequest,
  testApp,
  TestDatabase,
} from "#/modules/testing/index.ts";

const decodeList = Schema.decodeUnknownSync(
  Schema.toCodecJson(Schema.Array(ListedWishlist))
);

// One memo map: the handler and `database` share one PGlite database, so a
// test can seed Wishlists with the dates and deletions create cannot set.
const memoMap = Layer.makeMemoMapUnsafe();

const handler = testApp(TestDatabase, { memoMap });

const database = ManagedRuntime.make(TestDatabase, { memoMap });

let users = 0;

interface Caller {
  readonly email: string;
  readonly session: string;
}

const signUp = async (): Promise<Caller> => {
  users += 1;
  const email = `lister${users}@example.com`;

  const response = await handler(
    signUpRequest({
      displayName: `Lister ${users}`,
      email,
      password: "correct horse battery",
    })
  );

  return { email, session: cookiesOf(response) };
};

interface Seed {
  readonly name: string;
  readonly eventDate?: string | null;
  /** An ISO timestamp; `now()` when left out. */
  readonly createdAt?: string;
  readonly deleted?: boolean;
}

/** Inserts a Wishlist of `caller` straight into the database. */
const seed = async (caller: Caller, row: Seed): Promise<void> => {
  await database.runPromise(
    Effect.gen(function* seedWishlist() {
      const sql = yield* SqlClient.SqlClient;

      yield* sql`
        INSERT INTO wishlists (owner_id, name, event_date, created_at, deleted_at)
        SELECT id, ${row.name}, ${row.eventDate ?? null}::date,
          coalesce(${row.createdAt ?? null}::timestamptz, now()),
          ${row.deleted === true ? sql`now()` : sql`NULL`}
        FROM users WHERE email = ${caller.email}
      `;
    }).pipe(Effect.orDie)
  );
};

/**
 * Inserts Wishes into `caller`'s Wishlist `name`: one per `state`, a secret
 * one added by the caller themself (any User will do).
 */
const seedWishes = async (
  caller: Caller,
  name: string,
  states: readonly ("live" | "archived" | "deleted" | "secret")[]
): Promise<void> => {
  await database.runPromise(
    Effect.gen(function* seedWishRows() {
      const sql = yield* SqlClient.SqlClient;

      for (const state of states) {
        yield* sql`
          INSERT INTO wishes (wishlist_id, title, archived_at, deleted_at, added_by_id)
          SELECT wishlists.id, ${state},
            ${state === "archived" ? sql`now()` : sql`NULL`},
            ${state === "deleted" ? sql`now()` : sql`NULL`},
            ${state === "secret" ? sql`users.id` : sql`NULL`}
          FROM wishlists JOIN users ON users.id = wishlists.owner_id
          WHERE users.email = ${caller.email} AND wishlists.name = ${name}
        `;
      }
    }).pipe(Effect.orDie)
  );
};

const list = async (caller: Caller) => {
  const response = await handler(
    apiRequest("GET", "/wishlists", caller.session)
  );

  expect(response.status).toBe(200);

  return decodeList(await response.json());
};

const namesOf = (wishlists: readonly ListedWishlist[]) =>
  wishlists.map(({ name }) => name);

const DAY_MS = 86_400_000;

/** The UTC calendar date `days` from today. */
const utcDate = (days: number): string =>
  new Date(Date.now() + days * DAY_MS).toISOString().slice(0, 10);

describe("GET /api/wishlists", () => {
  afterAll(async () => {
    await database.dispose();
  });

  it("answers an empty list when the User has no Wishlist", async () => {
    const caller = await signUp();

    await expect(list(caller)).resolves.toStrictEqual([]);
  });

  it("orders upcoming soonest first, then undated newest first, then past most recent first", async () => {
    const caller = await signUp();

    await seed(caller, { eventDate: "2001-01-01", name: "Past, older" });
    await seed(caller, {
      createdAt: "2020-01-01T00:00:00Z",
      name: "Undated, older",
    });
    await seed(caller, { eventDate: utcDate(30), name: "Upcoming, later" });
    await seed(caller, { eventDate: "2010-06-15", name: "Past, recent" });
    await seed(caller, {
      createdAt: "2024-01-01T00:00:00Z",
      name: "Undated, newer",
    });
    await seed(caller, { eventDate: utcDate(2), name: "Upcoming, soon" });

    const wishlists = await list(caller);

    expect(namesOf(wishlists)).toStrictEqual([
      "Upcoming, soon",
      "Upcoming, later",
      "Undated, newer",
      "Undated, older",
      "Past, recent",
      "Past, older",
    ]);
    expect(wishlists.map(({ isPast }) => isPast)).toStrictEqual([
      false,
      false,
      false,
      false,
      true,
      true,
    ]);
    expect(wishlists[0]?.eventDate).toBe(utcDate(2));
    expect(wishlists[2]?.eventDate).toBeNull();
  });

  it("counts a Wishlist dated today as upcoming, and one dated yesterday as past", async () => {
    const caller = await signUp();

    await seed(caller, { eventDate: utcDate(-1), name: "Yesterday" });
    await seed(caller, { name: "Undated" });
    await seed(caller, { eventDate: utcDate(0), name: "Today" });

    const wishlists = await list(caller);

    expect(namesOf(wishlists)).toStrictEqual(["Today", "Undated", "Yesterday"]);
    expect(wishlists.map(({ isPast }) => isPast)).toStrictEqual([
      false,
      false,
      true,
    ]);
  });

  it("counts each Wishlist's live Wishes, never an archived, deleted or Secret one", async () => {
    const caller = await signUp();

    await seed(caller, { name: "Full" });
    await seed(caller, { createdAt: "2020-01-01T00:00:00Z", name: "Empty" });
    await seedWishes(caller, "Full", [
      "live",
      "live",
      "archived",
      "deleted",
      "secret",
    ]);

    const wishlists = await list(caller);

    expect(
      wishlists.map(({ name, wishCount }) => [name, wishCount])
    ).toStrictEqual([
      ["Full", 2],
      ["Empty", 0],
    ]);
  });

  it("breaks a tie of event dates with the newest first", async () => {
    const caller = await signUp();
    const date = utcDate(10);

    await seed(caller, {
      createdAt: "2020-01-01T00:00:00Z",
      eventDate: date,
      name: "Same day, older",
    });
    await seed(caller, {
      createdAt: "2024-01-01T00:00:00Z",
      eventDate: date,
      name: "Same day, newer",
    });
    await seed(caller, {
      createdAt: "2020-01-01T00:00:00Z",
      eventDate: "2001-01-01",
      name: "Past day, older",
    });
    await seed(caller, {
      createdAt: "2024-01-01T00:00:00Z",
      eventDate: "2001-01-01",
      name: "Past day, newer",
    });

    expect(namesOf(await list(caller))).toStrictEqual([
      "Same day, newer",
      "Same day, older",
      "Past day, newer",
      "Past day, older",
    ]);
  });

  it("leaves deleted Wishlists out, and another User's", async () => {
    const caller = await signUp();
    const other = await signUp();

    await seed(caller, { deleted: true, name: "Deleted" });
    await seed(caller, { name: "Live" });
    await seed(other, { name: "Not mine" });

    expect(namesOf(await list(caller))).toStrictEqual(["Live"]);
  });

  it("refuses a caller with no Session", async () => {
    const response = await handler(apiRequest("GET", "/wishlists"));

    expect(response.status).toBe(401);
  });
});
