import { Effect } from "effect";

import { executor, postgres } from "@zenvie/effect-kysely/kysely";

const { schema } = postgres();

/**
 * `notifications.details`: what a Reservation Notification is worded from (a
 * Wish's title, its Owner's display name), kept as it was when it was left,
 * since the Wish, Wishlist or Friend may be gone when it is read. Names and
 * titles only, never text: the reader's Language still words it. Null for a
 * kind that reads its subject live, such as a new Friend.
 */
export const addNotificationDetails = Effect.gen(
  function* addNotificationDetails() {
    const execute = yield* executor;

    yield* execute(
      schema.alterTable("notifications").addColumn("details", "jsonb")
    );
  }
);
