import { Effect } from "effect";
import { sql } from "kysely";

import { executor, postgres } from "@zenvie/effect-kysely/kysely";

const { schema } = postgres();

/**
 * One row per pending Friend request. The unique index on the unordered pair
 * keeps at most one between two Users, either way. `declined_at` hides it from
 * its recipient only. Deleting either User deletes it.
 */
export const createFriendRequests = Effect.gen(
  function* createFriendRequests() {
    const execute = yield* executor;

    yield* execute(
      schema
        .createTable("friend_requests")
        .addColumn("requester_id", "uuid", (column) =>
          column.notNull().references("users.id").onDelete("cascade")
        )
        .addColumn("recipient_id", "uuid", (column) =>
          column.notNull().references("users.id").onDelete("cascade")
        )
        .addColumn("created_at", "timestamptz", (column) =>
          column.notNull().defaultTo(sql`now()`)
        )
        .addColumn("declined_at", "timestamptz")
        .addPrimaryKeyConstraint("friend_requests_pkey", [
          "requester_id",
          "recipient_id",
        ])
        .addCheckConstraint(
          "friend_requests_not_self",
          sql`requester_id <> recipient_id`
        )
    );

    yield* execute(
      schema
        .createIndex("friend_requests_pair")
        .on("friend_requests")
        .columns([
          sql`(least(requester_id, recipient_id))`,
          sql`(greatest(requester_id, recipient_id))`,
        ])
        .unique()
    );

    yield* execute(
      schema
        .createIndex("friend_requests_recipient_idx")
        .on("friend_requests")
        .columns(["recipient_id"])
    );
  }
);
