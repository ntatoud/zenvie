import { assert, describe, it } from "@effect/vitest";
import { Duration, Effect } from "effect";
import { SqlClient } from "effect/sql";

import { DEV_USERS } from "@zenvie/contracts/auth/dev-sign-in";

import { replaceDataOnce } from "#/modules/database/index.ts";
import { TestDatabase } from "#/modules/testing/index.ts";
import { seed } from "#/seed.ts";

const timeout = Duration.toMillis(Duration.seconds(60));

const TABLES = [
  "users",
  "friendships",
  "circles",
  "circle_members",
  "wishlists",
  "wishlist_audience_circles",
  "wishlist_audience_friends",
  "wishes",
  "reservations",
  "user_pictures",
  "notifications",
] as const;

/** The number of rows of every table the seed fills. */
const counts = Effect.gen(function* counts() {
  const sql = yield* SqlClient.SqlClient;
  const result: Record<string, number> = {};

  for (const table of TABLES) {
    const [row] = yield* sql<{ readonly count: number }>`
      SELECT count(*)::int AS count FROM ${sql(table)}`;

    result[table] = row?.count ?? 0;
  }

  return result;
}).pipe(Effect.orDie);

// Who sees each live Wishlist, as its Audience says.
const VISIBLE = `
  WITH friends AS (
    SELECT first_user_id AS a, second_user_id AS b FROM friendships
    UNION ALL
    SELECT second_user_id, first_user_id FROM friendships
  ),
  visible AS (
    SELECT l.id AS wishlist_id, f.b AS user_id
    FROM wishlists l JOIN friends f ON f.a = l.owner_id
    WHERE l.audience = 'all-friends'
      OR (l.audience = 'some' AND (
        EXISTS (SELECT 1 FROM wishlist_audience_friends af
          WHERE af.wishlist_id = l.id AND af.friend_id = f.b)
        OR EXISTS (SELECT 1 FROM wishlist_audience_circles ac
          JOIN circle_members m ON m.circle_id = ac.circle_id
          WHERE ac.wishlist_id = l.id AND m.friend_id = f.b)))
  )`;

/** Rows that break a rule the services hold, each named; none expected. */
const broken = Effect.gen(function* broken() {
  const sql = yield* SqlClient.SqlClient;

  const rows = yield* sql.unsafe<{ readonly rule: string }>(`
    ${VISIBLE}
    SELECT 'Circle member not a Friend of its Owner' AS rule
    FROM circle_members m JOIN circles c ON c.id = m.circle_id
    WHERE NOT EXISTS (SELECT 1 FROM friends WHERE a = c.owner_id AND b = m.friend_id)
    UNION ALL
    SELECT 'Audience member not a Friend of the Owner'
    FROM wishlist_audience_friends af JOIN wishlists l ON l.id = af.wishlist_id
    WHERE NOT EXISTS (SELECT 1 FROM friends WHERE a = l.owner_id AND b = af.friend_id)
    UNION ALL
    SELECT 'Audience Circle of another Owner'
    FROM wishlist_audience_circles ac
    JOIN wishlists l ON l.id = ac.wishlist_id
    JOIN circles c ON c.id = ac.circle_id
    WHERE c.owner_id <> l.owner_id
    UNION ALL
    SELECT 'Audience some naming nobody'
    FROM wishlists l WHERE l.audience = 'some'
      AND NOT EXISTS (SELECT 1 FROM wishlist_audience_friends WHERE wishlist_id = l.id)
      AND NOT EXISTS (SELECT 1 FROM wishlist_audience_circles WHERE wishlist_id = l.id)
    UNION ALL
    SELECT 'Secret Wish by someone who does not see its Wishlist'
    FROM wishes w
    WHERE w.added_by_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM visible v
      WHERE v.wishlist_id = w.wishlist_id AND v.user_id = w.added_by_id)
    UNION ALL
    SELECT 'Reservation by someone who does not see its Wishlist'
    FROM reservations r JOIN wishes w ON w.id = r.wish_id
    WHERE NOT EXISTS (SELECT 1 FROM visible v
      WHERE v.wishlist_id = w.wishlist_id AND v.user_id = r.user_id)
    UNION ALL
    SELECT 'Secret Wish reserved by its creator'
    FROM reservations r JOIN wishes w ON w.id = r.wish_id
    WHERE w.added_by_id = r.user_id
    UNION ALL
    SELECT 'Secret Wish reserved Notification to someone who did not add it, or reserved it'
    FROM notifications n
    JOIN wishes w ON w.id = n.subject_id
    JOIN reservations r ON r.wish_id = w.id
    WHERE n.kind = 'secret-wish-reserved'
      AND (w.added_by_id IS DISTINCT FROM n.user_id OR r.user_id = n.user_id)
    UNION ALL
    SELECT 'New Friend Notification about someone not a Friend'
    FROM notifications n
    WHERE n.kind = 'new-friend'
      AND NOT EXISTS (SELECT 1 FROM friends WHERE a = n.user_id AND b = n.subject_id)
  `);

  return rows.map(({ rule }) => rule);
}).pipe(Effect.orDie);

/** A few rows the dev sign-in pages and the tests above them rely on. */
const landmarks = Effect.gen(function* landmarks() {
  const sql = yield* SqlClient.SqlClient;

  const reservations = yield* sql<{ readonly reservation: string }>`
    SELECT u.handle || ':' || w.title AS reservation FROM reservations r
    JOIN users u ON u.id = r.user_id
    JOIN wishes w ON w.id = r.wish_id
    WHERE u.handle = 'user' ORDER BY w.title`;

  const lonely = yield* sql<{ readonly handle: string }>`
    SELECT handle FROM users u WHERE NOT EXISTS (
      SELECT 1 FROM friendships
      WHERE first_user_id = u.id OR second_user_id = u.id)`;

  const audiences = yield* sql<{ readonly audience: string }>`
    SELECT DISTINCT audience FROM wishlists ORDER BY audience`;

  const pictures = yield* sql<{ readonly handle: string }>`
    SELECT u.handle FROM user_pictures p
    JOIN users u ON u.id = p.user_id AND u.picture_hash IS NOT NULL
    ORDER BY u.handle`;

  const notified = yield* sql<{ readonly handle: string }>`
    SELECT DISTINCT u.handle FROM notifications n
    JOIN users u ON u.id = n.user_id
    ORDER BY u.handle`;

  return {
    audiences: audiences.map(({ audience }) => audience),
    lonely: lonely.map(({ handle }) => handle),
    notified: notified.map(({ handle }) => handle),
    pictures: pictures.map(({ handle }) => handle),
    userReservations: reservations.map(({ reservation }) => reservation),
  };
}).pipe(Effect.orDie);

describe("pnpm db:seed's data", () => {
  it.effect(
    "fills every table, keeps the services' rules, and runs again without doubling a row",
    () =>
      Effect.gen(function* seeds() {
        yield* seed;
        const once = yield* counts;

        yield* seed;

        assert.deepStrictEqual(yield* counts, once);
        assert.strictEqual(once.users, DEV_USERS.length);

        for (const table of TABLES) {
          assert.isAbove(once[table] ?? 0, 0, table);
        }

        assert.deepStrictEqual(yield* broken, []);
        assert.deepStrictEqual(yield* landmarks, {
          audiences: ["all-friends", "only-me", "some"],
          lonely: ["hugo"],
          notified: ["admin", "alice", "friend", "user"],
          pictures: ["admin", "friend"],
          userReservations: [
            "user:Dutch oven",
            "user:Headphones",
            "user:Mechanical keyboard",
          ],
        });
      }).pipe(Effect.provide(TestDatabase)),
    timeout
  );

  it.effect(
    "fills a Deploy Preview's emptied database",
    () =>
      Effect.gen(function* fillsPreview() {
        assert.isTrue(yield* replaceDataOnce(seed));

        assert.strictEqual((yield* counts).users, DEV_USERS.length);
        assert.deepStrictEqual(yield* broken, []);
      }).pipe(Effect.provide(TestDatabase)),
    timeout
  );
});
