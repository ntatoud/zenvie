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
 * the app's client on it, every migration applied; `holdRow` and
 * `untilWaiting` order two transactions; `drop` removes it.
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

  const holdRow = async (table: string, id: string, key = "id") => {
    const locked = Deferred.makeUnsafe<boolean>();
    const released = Deferred.makeUnsafe<boolean>();

    const held = conductor.runPromise(
      Effect.gen(function* hold() {
        const sql = yield* SqlClient.SqlClient;

        yield* sql.withTransaction(
          Effect.gen(function* holdInTransaction() {
            yield* sql`SELECT ${sql(key)} FROM ${sql(table)} WHERE ${sql(key)} = ${id} FOR UPDATE`;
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

  return { drop, holdRow, layer, untilWaiting };
};
