import { PgClient } from "@effect/sql-pg";
import {
  Deferred,
  Effect,
  Layer,
  ManagedRuntime,
  Redacted,
  Schedule,
} from "effect";
import { SqlClient } from "effect/sql";
import type { SqlError } from "effect/sql";

import { migrate, nameTransforms } from "#/modules/database/index.ts";

const SERVER_URL = process.env.RACE_DATABASE_URL ?? "";

/** Whether a Postgres server is set for race tests. */
export const hasRacePostgres = SERVER_URL !== "";

const BASE_URL = hasRacePostgres ? SERVER_URL : "postgres://localhost/race";

const POLL = "10 millis";

const WAIT_LIMIT = "5 seconds";

const clientAt = (url: string) =>
  PgClient.layer({
    ...nameTransforms,
    maxConnections: 4,
    url: Redacted.make(url),
  });

const urlOf = (database: string) => {
  const url = new URL(BASE_URL);

  url.pathname = `/${database}`;

  return url.href;
};

const runSql = (statement: string) =>
  Effect.gen(function* run() {
    const sql = yield* SqlClient.SqlClient;

    yield* sql.unsafe(statement);
  }).pipe(Effect.orDie);

/**
 * A database of its own on the race Postgres, for one test file: `layer` is
 * the app's client on it, migrated; `holdRow`, `holdWrites` and
 * `untilWaiting` order two transactions; `countRows` reads; `drop` removes it.
 */
export const makeRaceDatabase = () => {
  const name = `race_${crypto.randomUUID().replaceAll("-", "")}`;
  const admin = ManagedRuntime.make(clientAt(BASE_URL));
  const conductor = ManagedRuntime.make(clientAt(urlOf(name)));
  let created = false;

  const layer = Layer.effectDiscard(
    Effect.promise(async () => {
      created = true;
      await admin.runPromise(runSql(`CREATE DATABASE ${name}`));
    }).pipe(Effect.andThen(migrate))
  ).pipe(Layer.provideMerge(clientAt(urlOf(name))), Layer.orDie);

  const drop = async () => {
    await conductor.dispose();

    if (created) {
      await admin.runPromise(
        runSql(`DROP DATABASE IF EXISTS ${name} WITH (FORCE)`)
      );
    }

    await admin.dispose();
  };

  // Runs `statement` in a transaction of its own, held open until the
  // function it returns commits it.
  const holdWith = async (
    statement: (
      sql: SqlClient.SqlClient
    ) => Effect.Effect<unknown, SqlError.SqlError>
  ) => {
    const locked = Deferred.makeUnsafe<boolean>();
    const released = Deferred.makeUnsafe<boolean>();

    const held = conductor.runPromise(
      Effect.gen(function* hold() {
        const sql = yield* SqlClient.SqlClient;

        yield* sql.withTransaction(
          Effect.gen(function* holdInTransaction() {
            yield* statement(sql);
            yield* Deferred.succeed(locked, true);
            yield* Deferred.await(released);
          })
        );
      }).pipe(Effect.orDie)
    );

    await conductor.runPromise(Deferred.await(locked));

    return async () => {
      await conductor.runPromise(Deferred.succeed(released, true));
      await held;
    };
  };

  /**
   * Locks the row `id` of `table` `for update` until the function it returns
   * commits. A transaction that reaches the row waits there, holding every
   * lock it took before.
   */
  const holdRow = async (table: string, id: string, key = "id") =>
    await holdWith(
      (sql) =>
        sql`SELECT ${sql(key)} FROM ${sql(table)} WHERE ${sql(key)} = ${id} FOR UPDATE`
    );

  /**
   * Locks `table` against writes until the function it returns commits: a
   * transaction that writes to it waits there, holding every lock it took
   * before. Reads go on.
   */
  const holdWrites = async (table: string) =>
    await holdWith((sql) => sql`LOCK TABLE ${sql(table)} IN EXCLUSIVE MODE`);

  const countRows = async (table: string) =>
    await conductor.runPromise(
      Effect.gen(function* count() {
        const sql = yield* SqlClient.SqlClient;

        const rows = yield* sql<{ readonly count: number }>`
          SELECT count(*)::int AS count FROM ${sql(table)}`;

        return rows[0]?.count ?? 0;
      }).pipe(Effect.orDie)
    );

  const untilWaiting = async (count: number) => {
    await conductor.runPromise(
      Effect.gen(function* waiting() {
        const sql = yield* SqlClient.SqlClient;

        const rows = yield* sql<{ readonly waiting: number }>`
          SELECT count(*)::int AS waiting FROM pg_stat_activity
          WHERE datname = current_database() AND wait_event_type = 'Lock'`;

        return rows[0]?.waiting ?? 0;
      }).pipe(
        Effect.orDie,
        Effect.repeat({
          schedule: Schedule.spaced(POLL),
          until: (waiting) => waiting >= count,
        }),
        Effect.timeout(WAIT_LIMIT),
        Effect.orDie
      )
    );
  };

  return { countRows, drop, holdRow, holdWrites, layer, untilWaiting };
};
