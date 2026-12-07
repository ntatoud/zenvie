import { readdirSync } from "node:fs";

import { assert, describe, it } from "@effect/vitest";
import { ConfigProvider, Effect, Layer } from "effect";
import { SqlClient } from "effect/sql";

import {
  DatabaseUnreachable,
  migrate,
  MigratedDatabase,
} from "#/modules/database/index.ts";
import { EmptyDatabase } from "#/modules/testing/index.ts";

// One file per migration, named `<id>-<name>.ts`.
const migrationIds = readdirSync(new URL("lib/migrations", import.meta.url))
  .map((file) => Number(file.slice(0, file.indexOf("-"))))
  .toSorted((a, b) => a - b);

// No server listens on port 1: the connection is refused at once.
const unreachableUrl = "postgres://zenvie:s3cret@127.0.0.1:1/zenvie";

const migratesOnce = Effect.gen(function* migratesOnce() {
  const sql = yield* SqlClient.SqlClient;

  yield* migrate;
  yield* migrate;

  const tables = yield* sql<{ readonly tableName: string }>`
    SELECT table_name FROM information_schema.tables
    WHERE table_schema = 'public' ORDER BY table_name`;

  const applied = yield* sql<{ readonly migrationId: number }>`
    SELECT migration_id FROM effect_sql_migrations`;

  assert.deepStrictEqual(
    tables.map(({ tableName }) => tableName),
    [
      "auth_credentials",
      "auth_identifiers",
      "auth_passwords",
      "auth_pending",
      "auth_proofs",
      "auth_sessions",
      "circle_members",
      "circles",
      "effect_sql_migrations",
      "feature_flags",
      "feedback_sends",
      "friendships",
      "notifications",
      "reservations",
      "user_pictures",
      "users",
      "wishes",
      "wishlist_audience_circles",
      "wishlist_audience_friends",
      "wishlists",
    ]
  );
  assert.deepStrictEqual(
    applied.map(({ migrationId }) => migrationId),
    migrationIds
  );
}).pipe(Effect.provide(EmptyDatabase));

const checksRole = Effect.gen(function* checksRole() {
  const sql = yield* SqlClient.SqlClient;

  yield* migrate;

  const insert = (handle: string, role: string | null) => sql`
    INSERT INTO users (email, display_name, handle, auth_revision, role)
    VALUES (${`${handle}@example.com`}, 'Someone', ${handle}, 'r1', ${role})`;

  yield* insert("none", null);
  yield* insert("admin", "admin");

  const refused = yield* insert("super", "superuser").pipe(Effect.flip);

  assert.strictEqual(refused._tag, "SqlError");
}).pipe(Effect.provide(EmptyDatabase));

const checksHandle = Effect.gen(function* checksHandle() {
  const sql = yield* SqlClient.SqlClient;

  yield* migrate;

  const insert = (email: string, handle: string) => sql`
    INSERT INTO users (email, display_name, handle, auth_revision)
    VALUES (${email}, 'Someone', ${handle}, 'r1')`;

  yield* insert("ada@example.com", "ada_99");

  const taken = yield* insert("other@example.com", "ada_99").pipe(Effect.flip);

  const uppercase = yield* insert("upper@example.com", "Ada").pipe(Effect.flip);

  assert.strictEqual(taken._tag, "SqlError");
  assert.strictEqual(uppercase._tag, "SqlError");
}).pipe(Effect.provide(EmptyDatabase));

const failsUnreachable = Effect.gen(function* failsUnreachable() {
  const error = yield* Layer.build(MigratedDatabase).pipe(
    Effect.scoped,
    Effect.provide(
      ConfigProvider.layer(
        ConfigProvider.fromEnvRecord({ DATABASE_URL: unreachableUrl })
      )
    ),
    Effect.flip
  );

  assert.instanceOf(error, DatabaseUnreachable);
  assert.include(error.message, "postgres://zenvie:***@127.0.0.1:1/zenvie");
  assert.notInclude(error.message, "s3cret");
});

describe("database", () => {
  it.effect(
    "migrate creates the tables, and running it again changes nothing",
    () => migratesOnce
  );

  it.effect("a User's role is null or admin, nothing else", () => checksRole);

  it.effect("a User's Handle is unique and lowercase", () => checksHandle);

  it.effect(
    "fails with DatabaseUnreachable, the password masked, when Postgres refuses",
    () => failsUnreachable
  );
});
