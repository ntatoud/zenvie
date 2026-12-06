import { Effect, Schema } from "effect";
import { SqlSchema } from "effect/sql";
import { sql } from "kysely";

import {
  ExportedSession,
  ExportedUser,
} from "@zenvie/contracts/auth/data-export";
import { executor } from "@zenvie/effect-kysely/kysely";

import { db } from "#/modules/database/index.ts";

// yielded keeps a Session's dates as epoch milliseconds.
const fromMillis = (column: string) =>
  sql<Date>`to_timestamp(${sql.ref(column)} / 1000.0)`;

const stillLive = (column: string) =>
  sql<boolean>`${sql.ref(column)} > extract(epoch from now()) * 1000`;

/**
 * The queries of the User's details and Sessions, as a Data export holds
 * them. A Session past either expiry is no Session, though yielded has not
 * swept its row yet. A SqlError, or a row that does not decode, is a defect.
 */
export const makeAccountQueries = Effect.gen(function* makeAccountQueries() {
  const execute = yield* executor;

  const detailsOf = SqlSchema.findOne({
    Request: Schema.String,
    Result: ExportedUser,
    execute: (id) =>
      execute(
        db
          .selectFrom("users")
          .select([
            "id",
            "email",
            "handle",
            "displayName",
            "role",
            "createdAt as signedUpAt",
          ])
          .where("id", "=", id)
      ),
  });

  const sessionsOf = SqlSchema.findAll({
    Request: Schema.String,
    Result: ExportedSession,
    execute: (id) =>
      execute(
        db
          .selectFrom("authSessions")
          .select([
            "sessionId as id",
            fromMillis("issuedAt").as("signedInAt"),
            fromMillis("expiresAt").as("expiresAt"),
            fromMillis("absoluteExpiresAt").as("lastsUntil"),
          ])
          .where("subjectId", "=", id)
          .where(stillLive("expiresAt"))
          .where(stillLive("absoluteExpiresAt"))
          .orderBy("issuedAt")
      ),
  });

  return {
    detailsOf: (id: string) => detailsOf(id).pipe(Effect.orDie),
    sessionsOf: (id: string) => sessionsOf(id).pipe(Effect.orDie),
  };
});
