import { readdirSync } from "node:fs";

import { assert, describe, it } from "@effect/vitest";
import { Effect } from "effect";
import { SqlClient } from "effect/sql";

import { DEV_USERS } from "@zenvie/contracts/auth/dev-sign-in";

import { SeededDatabase, TestDatabase } from "#/test/harness.ts";

const migrationCount = readdirSync(
  new URL("../modules/database/lib/migrations", import.meta.url)
).length;

const contents = Effect.gen(function* contents() {
  const sql = yield* SqlClient.SqlClient;

  const users = yield* sql<{
    readonly email: string;
  }>`SELECT email FROM users ORDER BY email`;

  const flags = yield* sql<{
    readonly name: string;
  }>`SELECT name FROM feature_flags`;

  const migrations = yield* sql<{
    readonly id: number;
  }>`SELECT migration_id AS id FROM effect_sql_migrations`;

  return {
    flags: flags.map(({ name }) => name),
    migrations: migrations.length,
    users: users.map(({ email }) => email),
  };
}).pipe(Effect.orDie);

const writeAFlag = Effect.gen(function* writeAFlag() {
  const sql = yield* SqlClient.SqlClient;

  yield* sql`INSERT INTO feature_flags (name, enabled) VALUES ('left', true)`;
}).pipe(Effect.orDie);

describe("a TestDatabase", () => {
  it.effect("starts with every migration applied and no row", () =>
    Effect.gen(function* startsEmpty() {
      assert.deepStrictEqual(yield* contents, {
        flags: [],
        migrations: migrationCount,
        users: [],
      });
    }).pipe(Effect.provide(TestDatabase))
  );

  it.effect("keeps no row another database wrote", () =>
    Effect.gen(function* isolated() {
      yield* writeAFlag.pipe(Effect.provide(TestDatabase));

      assert.deepStrictEqual(
        (yield* contents.pipe(Effect.provide(TestDatabase))).flags,
        []
      );
    })
  );
});

describe("a SeededDatabase", () => {
  it.effect("holds the dev Users, and no row another database wrote", () =>
    Effect.gen(function* seeded() {
      yield* writeAFlag.pipe(Effect.provide(SeededDatabase));

      assert.deepStrictEqual(
        yield* contents.pipe(Effect.provide(SeededDatabase)),
        {
          flags: [],
          migrations: migrationCount,
          users: DEV_USERS.map(({ email }) => email).toSorted(),
        }
      );
    })
  );
});
