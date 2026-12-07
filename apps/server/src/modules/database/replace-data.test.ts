import { assert, describe, it } from "@effect/vitest";
import { Effect } from "effect";
import { SqlClient } from "effect/sql";

import { migrate, replaceDataOnce } from "#/modules/database/index.ts";
import { EmptyDatabase } from "#/modules/testing/index.ts";

const insertUser = (handle: string) =>
  Effect.gen(function* insertsUser() {
    const sql = yield* SqlClient.SqlClient;

    const [user] = yield* sql<{ readonly id: string }>`
      INSERT INTO users (email, display_name, handle, auth_revision)
      VALUES (${`${handle}@example.org`}, 'Someone', ${handle}, 'r1')
      RETURNING id`;

    yield* sql`
      INSERT INTO wishlists (owner_id, name) VALUES (${user?.id}, 'Private')`;
    yield* sql`
      INSERT INTO auth_pending (module_id, kind, digest, version, flow_id,
        subject_id, binding_digest, snapshot, expires_at, attempt_limit,
        failed_attempts, consumed)
      VALUES ('m', 'k', ${handle}, 'v', 'f', ${user?.id}, 'b', '{}', 0, 1, 0, false)`;
  }).pipe(Effect.orDie);

const handles = Effect.gen(function* handles() {
  const sql = yield* SqlClient.SqlClient;

  const rows = yield* sql<{ readonly handle: string }>`
    SELECT handle FROM users ORDER BY handle`;

  return rows.map(({ handle }) => handle);
}).pipe(Effect.orDie);

const count = (table: string) =>
  Effect.gen(function* counts() {
    const sql = yield* SqlClient.SqlClient;

    const rows = yield* sql`SELECT 1 FROM ${sql(table)}`;

    return rows.length;
  }).pipe(Effect.orDie);

describe("replacing a preview's data", () => {
  it.effect("empties every table, then fills it with the given data", () =>
    Effect.gen(function* replaces() {
      yield* migrate;
      yield* insertUser("production");

      assert.isTrue(yield* replaceDataOnce(insertUser("seeded")));

      assert.deepStrictEqual(yield* handles, ["seeded"]);
      assert.strictEqual(yield* count("wishlists"), 1);
      assert.strictEqual(yield* count("auth_pending"), 1);
    }).pipe(Effect.provide(EmptyDatabase))
  );

  it.effect("runs once: data added after it survives the next build", () =>
    Effect.gen(function* runsOnce() {
      yield* migrate;
      yield* replaceDataOnce(insertUser("seeded"));
      yield* insertUser("tester");

      assert.isFalse(yield* replaceDataOnce(insertUser("again")));

      assert.deepStrictEqual(yield* handles, ["seeded", "tester"]);
    }).pipe(Effect.provide(EmptyDatabase))
  );

  it.effect("fills again a database whose fill failed", () =>
    Effect.gen(function* retries() {
      yield* migrate;

      const failed = yield* replaceDataOnce(
        insertUser("half").pipe(Effect.andThen(Effect.die("fill failed")))
      ).pipe(Effect.exit);

      assert.isTrue(failed._tag === "Failure");
      assert.isTrue(yield* replaceDataOnce(insertUser("seeded")));
      assert.deepStrictEqual(yield* handles, ["seeded"]);
    }).pipe(Effect.provide(EmptyDatabase))
  );
});
