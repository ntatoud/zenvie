import { PgliteClient } from "@effect/sql-pglite";
import { assert, it } from "@effect/vitest";
import { Effect, Layer, String } from "effect";
import { SqlClient } from "effect/sql";
import { CamelCasePlugin } from "kysely";
import { describe, expect, expectTypeOf } from "vite-plus/test";

import { executor, postgres } from "#/kysely.ts";

interface Database {
  readonly notes: { readonly id: string; readonly bodyText: string };
}

const db = postgres<Database>({ plugins: [new CamelCasePlugin()] });

// Configured as the server's client: snake_case columns, camelCase rows.
const Postgres = Layer.effectDiscard(
  Effect.gen(function* createNotes() {
    const sql = yield* SqlClient.SqlClient;

    yield* sql`CREATE TABLE notes (id text CONSTRAINT notes_pkey PRIMARY KEY, body_text text NOT NULL)`;
  })
).pipe(
  Layer.provideMerge(
    PgliteClient.layer({
      transformQueryNames: String.camelToSnake,
      transformResultNames: String.snakeToCamel,
    })
  ),
  Layer.orDie
);

const insert = Effect.fn("insert")(function* insert(
  bodyText: string,
  id: string = crypto.randomUUID()
) {
  const execute = yield* executor;
  yield* execute(db.insertInto("notes").values({ bodyText, id }));

  return id;
});

const find = Effect.fn("find")(function* find(id: string) {
  const execute = yield* executor;

  return yield* execute(
    db.selectFrom("notes").selectAll().where("id", "=", id)
  );
});

const runsOnSqlClient = Effect.gen(function* runsOnSqlClient() {
  const id = yield* insert("milk");

  assert.deepStrictEqual(yield* find(id), [{ bodyText: "milk", id }]);
});

const bindsParameter = Effect.gen(function* bindsParameter() {
  const bodyText = "'); DROP TABLE notes; --";
  const id = yield* insert(bodyText);

  assert.deepStrictEqual(yield* find(id), [{ bodyText, id }]);
});

const joinsTransaction = Effect.gen(function* joinsTransaction() {
  const sql = yield* SqlClient.SqlClient;
  const id = crypto.randomUUID();

  yield* sql
    .withTransaction(
      insert("rolled back", id).pipe(Effect.andThen(Effect.fail("halfway")))
    )
    .pipe(Effect.ignore);

  assert.deepStrictEqual(yield* find(id), []);
});

const typesWriteWithoutReturning = Effect.gen(
  function* typesWriteWithoutReturning() {
    const execute = yield* executor;

    const rows = yield* execute(
      db.deleteFrom("notes").where("id", "=", crypto.randomUUID())
    );

    expectTypeOf(rows).toEqualTypeOf<readonly never[]>();
    assert.deepStrictEqual(rows, []);
  }
);

const namesConstraint = Effect.gen(function* namesConstraint() {
  const id = yield* insert("first");
  const execute = yield* executor;

  const error = yield* execute(
    db.insertInto("notes").values({ bodyText: "second", id })
  ).pipe(Effect.flip);

  assert.isTrue(
    error.reason._tag === "UniqueViolation" &&
      error.reason.constraint === "notes_pkey"
  );
});

it.layer(Postgres)("executor", (database) => {
  database.effect(
    "runs the query on the SqlClient, camelCase on both sides",
    () => runsOnSqlClient
  );

  database.effect(
    "binds a value as a parameter, never as SQL",
    () => bindsParameter
  );

  database.effect("joins the transaction of its fiber", () => joinsTransaction);

  database.effect(
    "types a write without returning as returning no rows",
    () => typesWriteWithoutReturning
  );

  database.effect(
    "fails with the SqlError of the client",
    () => namesConstraint
  );
});

describe("postgres()", () => {
  it("refuses Kysely's own execute, which would return no rows", async () => {
    expect.hasAssertions();

    await expect(db.selectFrom("notes").selectAll().execute()).rejects.toThrow(
      /executor of @zenvie\/effect-kysely/u
    );
  });
});
