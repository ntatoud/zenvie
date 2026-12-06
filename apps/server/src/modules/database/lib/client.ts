import { NodeServices } from "@effect/platform-node";
import { PgClient, PgMigrator } from "@effect/sql-pg";
import { Effect, Layer, Redacted, Schema } from "effect";
import type { Config } from "effect";
import type { SqlClient } from "effect/sql";
import type { MigrationError } from "effect/sql/Migrator";
import type { SqlError } from "effect/sql/SqlError";

import { DatabaseEnv } from "#/env.ts";
import { migrations } from "#/modules/database/lib/migrations.ts";
import { nameTransforms } from "#/modules/database/lib/names.ts";

type DatabaseSettings = Config.Success<typeof DatabaseEnv>;

const POSTGRES_PROTOCOLS = new Set(["postgres:", "postgresql:"]);

const withoutPassword = (url: string): string => {
  const parsed = URL.parse(url);

  if (parsed === null || !POSTGRES_PROTOCOLS.has(parsed.protocol)) {
    return "a DATABASE_URL that is not a postgres URL";
  }

  if (parsed.password !== "") {
    parsed.password = "***";
  }

  if (parsed.searchParams.has("password")) {
    parsed.searchParams.set("password", "***");
  }

  return parsed.href;
};

export class DatabaseUnreachable extends Schema.TaggedError<
  DatabaseUnreachable,
  { readonly brand: unique symbol }
>()("DatabaseUnreachable", { cause: Schema.Defect(), url: Schema.String }) {
  override get message(): string {
    return `Cannot connect to Postgres at ${this.url}`;
  }
}

const refusesConnection = (error: SqlError): boolean =>
  error.reason._tag === "ConnectionError" ||
  error.reason._tag === "AuthenticationError";

const postgresAt = ({
  url,
  maxConnections,
}: DatabaseSettings): Layer.Layer<
  PgClient.PgClient | SqlClient.SqlClient,
  SqlError
> => PgClient.layer({ ...nameTransforms, maxConnections, url });

const Migrations = PgMigrator.layer({ loader: migrations });

/**
 * A Postgres client on `config`, built once the pending migrations ran; a
 * connection refused fails with `DatabaseUnreachable`.
 */
const migratedDatabaseAt = (
  config: DatabaseSettings
): Layer.Layer<
  PgClient.PgClient | SqlClient.SqlClient,
  MigrationError | SqlError | DatabaseUnreachable
> =>
  Migrations.pipe(
    Layer.provideMerge(postgresAt(config)),
    Layer.catchTag("SqlError", (cause) =>
      Layer.effectContext<
        PgClient.PgClient | SqlClient.SqlClient,
        DatabaseUnreachable | SqlError,
        never
      >(
        refusesConnection(cause)
          ? Effect.fail(
              new DatabaseUnreachable({
                cause,
                url: withoutPassword(Redacted.value(config.url)),
              })
            )
          : Effect.fail(cause)
      )
    ),
    Layer.provide(NodeServices.layer)
  );

/**
 * The database of DATABASE_URL, as the server uses it: no migration, and no
 * connection until the first query. The build migrates it (ADR 0014).
 */
export const Database = Layer.unwrap(DatabaseEnv.pipe(Effect.map(postgresAt)));

export const MigratedDatabase = Layer.unwrap(
  DatabaseEnv.pipe(Effect.map(migratedDatabaseAt))
);
