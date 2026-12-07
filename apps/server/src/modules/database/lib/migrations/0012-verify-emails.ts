import { Effect } from "effect";
import { sql } from "kysely";

import { executor, postgres } from "@zenvie/effect-kysely/kysely";

interface AuthIdentifiers {
  namespace: string;
  verified_at: string | null;
}

// The columns this migration writes, as they were when it was written.
const db = postgres<{ auth_identifiers: AuthIdentifiers }>();

/**
 * Marks every User's email verified, as Sign-up now does: yielded sends a
 * Reset email only to a verified email, and Sign-up checks no inbox.
 */
export const verifyEmails = Effect.gen(function* verifyEmails() {
  const execute = yield* executor;

  yield* execute(
    db
      .updateTable("auth_identifiers")
      .set({
        verified_at: sql<string>`(extract(epoch from now()) * 1000)::bigint`,
      })
      .where("namespace", "=", "email")
      .where("verified_at", "is", null)
  );
});
