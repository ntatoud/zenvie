import { createHash, randomUUID } from "node:crypto";

import { Proofs } from "@yielded/auth";
import { Context, DateTime, Duration, Effect, Option, Redacted } from "effect";
import type { HttpServerRequest } from "effect/http";
import { SqlClient } from "effect/sql";
import { sql } from "kysely";

import {
  PASSWORD_RESET_EMAIL_LIMIT,
  PASSWORD_RESET_NETWORK_LIMIT,
  PASSWORD_RESET_WINDOW_HOURS,
} from "@zenvie/contracts/auth/password-reset";
import { executor } from "@zenvie/effect-kysely/kysely";
import type { Locale } from "@zenvie/i18n/runtime";

import type { AppAuth } from "#/modules/auth/lib/auth.ts";
import {
  countColumn,
  db,
  inTransaction,
  makeCountRows,
} from "#/modules/database/index.ts";
import { SEND_TIMEOUT } from "#/modules/emails/index.ts";

export interface ResetRequest {
  readonly email: string;
  readonly network: string;
  readonly language: Locale;
}

interface AuthResetRequest extends ResetRequest {
  readonly auth: Effect.Success<typeof AppAuth>;
}

const WINDOW = Duration.hours(PASSWORD_RESET_WINDOW_HOURS);

const PASSWORD_RESET_FLOW = "password-reset";

const CLIENT_IP_HEADER = "x-nf-client-connection-ip";

/**
 * Netlify's client address, else the socket's, else one key shared by every
 * request without either (tests, and `vp dev` behind its proxy).
 */
export const requestNetwork = (request: HttpServerRequest.HttpServerRequest) =>
  request.headers[CLIENT_IP_HEADER] ??
  Option.getOrElse(request.remoteAddress, () => "unknown");

/**
 * When every request answers, sent or not, so its time tells no User's email
 * apart: past the longest send, render and queries included; any request
 * still running then is cut short.
 */
export const ResetAnswerTime = Context.Reference<Duration.Duration>(
  "zenvie/auth/ResetAnswerTime",
  { defaultValue: () => Duration.sum(SEND_TIMEOUT, Duration.seconds(1)) }
);

const digestOf = (value: string) =>
  createHash("sha256").update(value).digest("hex");

const resetLockKeys = ({ email, network }: ResetRequest) => ({
  email: `password-reset:email:${digestOf(email)}`,
  network: `password-reset:network:${digestOf(network)}`,
});

const makeResetRequestQueries = Effect.gen(function* makeResetRequestQueries() {
  const execute = yield* executor;
  const countRows = yield* makeCountRows;

  const lock = (key: string) =>
    execute(
      db.selectNoFrom(sql`pg_advisory_xact_lock(hashtext(${key}))`.as("locked"))
    ).pipe(Effect.orDie);

  return {
    countSince: (
      column: "emailDigest" | "networkDigest",
      digest: string,
      since: Date
    ) =>
      countRows(
        db
          .selectFrom("passwordResetRequests")
          .select(countColumn)
          .where(column, "=", digest)
          .where("requestedAt", ">", since)
      ),
    insert: (row: {
      readonly emailDigest: string;
      readonly networkDigest: string;
      readonly requestedAt: Date;
    }) =>
      execute(db.insertInto("passwordResetRequests").values(row)).pipe(
        Effect.orDie
      ),
    lock,
    prune: (before: Date) =>
      execute(
        db
          .deleteFrom("passwordResetRequests")
          .where("requestedAt", "<=", before)
      ).pipe(Effect.orDie),
  };
});

// WARNING: yielded refuses to issue inside a transaction it does not own: send only once `admit` has committed.
const sendResetEmail = ({ auth, email, network, language }: AuthResetRequest) =>
  auth
    .requestReset("password", {
      email,
      flowId: PASSWORD_RESET_FLOW,
      locale: language,
      requestId: randomUUID(),
    })
    .pipe(
      Effect.provideService(
        Proofs.ProofRequestContext,
        Effect.succeed({ networkKey: Redacted.make(network) })
      ),
      Effect.ignore({ log: "Warn", message: "Reset email not sent" }),
      // WARNING: a failed render is a defect; a 500 would tell a User's email apart.
      Effect.catchDefect((defect) =>
        Effect.logError("Reset email not sent", defect)
      )
    );

/**
 * Password reset requests, limited per email and per network, counted in the
 * database: each Netlify instance has its own memory. A request held back, or
 * for an email no User has, answers as one that sent, and as late.
 */
export const makePasswordResets = Effect.gen(function* makePasswordResets() {
  const queries = yield* makeResetRequestQueries;
  const sqlClient = yield* SqlClient.SqlClient;

  const admit = Effect.fn("PasswordResets.admit")(function* admit(
    request: ResetRequest,
    now: DateTime.Utc
  ) {
    const emailDigest = digestOf(request.email);
    const networkDigest = digestOf(request.network);
    const since = DateTime.toDateUtc(DateTime.subtractDuration(now, WINDOW));

    const keys = resetLockKeys(request);

    // WARNING: the email's lock before the network's, so two requests never wait on each other's.
    yield* queries.lock(keys.email);
    yield* queries.lock(keys.network);

    const byEmail = yield* queries.countSince(
      "emailDigest",
      emailDigest,
      since
    );

    const byNetwork = yield* queries.countSince(
      "networkDigest",
      networkDigest,
      since
    );

    if (
      byEmail >= PASSWORD_RESET_EMAIL_LIMIT ||
      byNetwork >= PASSWORD_RESET_NETWORK_LIMIT
    ) {
      return false;
    }

    yield* queries.insert({
      emailDigest,
      networkDigest,
      requestedAt: DateTime.toDateUtc(now),
    });

    return true;
  }, inTransaction(sqlClient));

  const handle = Effect.fn("PasswordResets.handle")(function* handle(
    request: AuthResetRequest
  ) {
    const now = yield* DateTime.now;

    const admitted = yield* admit(request, now);

    yield* queries.prune(
      DateTime.toDateUtc(DateTime.subtractDuration(now, WINDOW))
    );

    if (admitted) {
      yield* sendResetEmail(request);
    }
  });

  return (request: AuthResetRequest) =>
    Effect.gen(function* answer() {
      const answerTime = yield* ResetAnswerTime;

      yield* Effect.all(
        [
          handle(request).pipe(
            Effect.timeoutOrElse({
              duration: answerTime,
              orElse: () =>
                Effect.logWarning("Password reset request cut short"),
            })
          ),
          Effect.sleep(answerTime),
        ],
        { concurrency: 2, discard: true }
      );
    });
});
