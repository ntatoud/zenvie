import { Effect } from "effect";

import { executor, postgres } from "@zenvie/effect-kysely/kysely";

const { schema } = postgres();

/**
 * One row per Password reset request let through, for the limits: SHA-256
 * digests of the email and the network, never either itself. No link to
 * `users`: an email with no User counts too, so a limit tells nothing.
 */
export const createPasswordResetRequests = Effect.gen(
  function* createPasswordResetRequests() {
    const execute = yield* executor;

    yield* execute(
      schema
        .createTable("password_reset_requests")
        .addColumn("email_digest", "text", (column) => column.notNull())
        .addColumn("network_digest", "text", (column) => column.notNull())
        .addColumn("requested_at", "timestamptz", (column) => column.notNull())
    );

    yield* execute(
      schema
        .createIndex("password_reset_requests_email_digest_requested_at")
        .on("password_reset_requests")
        .columns(["email_digest", "requested_at"])
    );

    yield* execute(
      schema
        .createIndex("password_reset_requests_network_digest_requested_at")
        .on("password_reset_requests")
        .columns(["network_digest", "requested_at"])
    );

    yield* execute(
      schema
        .createIndex("password_reset_requests_requested_at")
        .on("password_reset_requests")
        .column("requested_at")
    );
  }
);
