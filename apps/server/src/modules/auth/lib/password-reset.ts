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

type AuthClient = Effect.Success<typeof AppAuth>;

const WINDOW = Duration.hours(PASSWORD_RESET_WINDOW_HOURS);

/**
 * yielded binds a reset to its flow and its email: the page the link opens,
 * on any device, finishes it with this same flow and the email.
 */
const PASSWORD_RESET_FLOW = "password-reset";

/** The address Netlify saw the request come from; it overwrites any sent. */
const CLIENT_IP_HEADER = "x-nf-client-connection-ip";

/**
 * The network a request comes from: Netlify's client address, else the
 * socket's, else one key shared by every request without either (tests, and
 * `vp dev` behind its proxy).
 */
export const requestNetwork = (
  request: HttpServerRequest.HttpServerRequest
): string =>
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

const digestOf = (value: string): string =>
  createHash("sha256").update(value).digest("hex");

/** The advisory lock key of `email`'s count, and of `network`'s. */
const resetLockKeys = (email: string, network: string) => ({
  email: `password-reset:email:${digestOf(email)}`,
  network: `password-reset:network:${digestOf(network)}`,
});

const makeResetRequestQueries = Effect.gen(function* makeResetRequestQueries() {
  const execute = yield* executor;
  const countRows = yield* makeCountRows;

  // Held until the transaction ends: two requests for one key take turns.
  const lock = (key: string) =>
    execute(
      db.selectNoFrom(sql`pg_advisory_xact_lock(hashtext(${key}))`.as("locked"))
    ).pipe(Effect.orDie);

  return {
    countByEmail: (emailDigest: string, since: Date) =>
      countRows(
        db
          .selectFrom("passwordResetRequests")
          .select(countColumn)
          .where("emailDigest", "=", emailDigest)
          .where("requestedAt", ">", since)
      ),
    countByNetwork: (networkDigest: string, since: Date) =>
      countRows(
        db
          .selectFrom("passwordResetRequests")
          .select(countColumn)
          .where("networkDigest", "=", networkDigest)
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
    // Always the email's lock first, then the network's: two requests never
    // wait on each other's.
    lock,
    /** Every row requested at or before `before`. */
    prune: (before: Date) =>
      execute(
        db
          .deleteFrom("passwordResetRequests")
          .where("requestedAt", "<=", before)
      ).pipe(Effect.orDie),
  };
});

// yielded refuses to issue inside a transaction it does not own, so the
// Reset email is asked for once `admit` has committed.
const sendResetEmail = (
  auth: AuthClient,
  email: string,
  network: string,
  language: Locale
) =>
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
      // A render that failed is a defect, which yielded passes on: it must
      // answer as a send that went, or a 500 would tell a User's email apart.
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

  // Whether the request is within both limits; it then counts.
  const admit = Effect.fn("PasswordResets.admit")(function* admit(
    email: string,
    network: string,
    now: DateTime.Utc
  ) {
    const emailDigest = digestOf(email);
    const networkDigest = digestOf(network);
    const since = DateTime.toDateUtc(DateTime.subtractDuration(now, WINDOW));

    const keys = resetLockKeys(email, network);

    yield* queries.lock(keys.email);
    yield* queries.lock(keys.network);

    const byEmail = yield* queries.countByEmail(emailDigest, since);
    const byNetwork = yield* queries.countByNetwork(networkDigest, since);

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
    auth: AuthClient,
    email: string,
    network: string,
    language: Locale
  ) {
    const now = yield* DateTime.now;

    const admitted = yield* admit(email, network, now);

    // Every email's rows past the window, outside the locks: no row outlives
    // the window by more than the next request.
    yield* queries.prune(
      DateTime.toDateUtc(DateTime.subtractDuration(now, WINDOW))
    );

    if (admitted) {
      yield* sendResetEmail(auth, email, network, language);
    }
  });

  return (auth: AuthClient, email: string, network: string, language: Locale) =>
    Effect.gen(function* request() {
      const answerTime = yield* ResetAnswerTime;

      yield* Effect.all(
        [
          handle(auth, email, network, language).pipe(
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
