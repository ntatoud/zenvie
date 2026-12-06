import { Effect } from "effect";

import { executor, postgres } from "@zenvie/effect-kysely/kysely";

const { schema } = postgres();

/**
 * `notifications.details`: names and titles a Notification is worded from,
 * kept as sent, since its Wish, Wishlist or Friend may be gone when read.
 * Null for a kind that reads its subject live, such as a new Friend.
 */
export const addNotificationDetails = Effect.gen(
  function* addNotificationDetails() {
    const execute = yield* executor;

    yield* execute(
      schema.alterTable("notifications").addColumn("details", "jsonb")
    );
  }
);
