import { Context, Effect, Layer } from "effect";
import { SqlClient } from "effect/sql";

import {
  NotificationNotFound,
  UnreadCount,
} from "@zenvie/contracts/notifications/notification";
import type {
  FriendDetails,
  Notification,
  WishArchivedDetails,
  WishDetails,
  WishlistDetails,
} from "@zenvie/contracts/notifications/notification";

import { inTransaction } from "#/modules/database/index.ts";
import { makeNotificationsQueries } from "#/modules/notifications/lib/queries.ts";

type Queries = Effect.Success<typeof makeNotificationsQueries>;

/** A kind about a Wish, and what it is worded from; its subject is the Wish. */
export type WishSubject =
  | {
      readonly kind: "wish-changed" | "wish-deleted";
      readonly details: typeof WishDetails.Type;
    }
  | {
      readonly kind: "wish-archived";
      readonly details: typeof WishArchivedDetails.Type;
    };

/** A kind, the id of its subject, and what it is worded from. */
type Subject =
  | {
      readonly kind: "new-friend" | "shared-wishlist" | "secret-wish-reserved";
      /** The new Friend, the Wishlist, or the Secret Wish. */
      readonly subjectId: string;
    }
  | (WishSubject & {
      /** The Wish. */
      readonly subjectId: string;
    })
  | {
      readonly kind: "wishlist-deleted";
      /** The Wishlist. */
      readonly subjectId: string;
      readonly details: typeof WishlistDetails.Type;
    }
  | {
      readonly kind: "reservations-cancelled" | "friend-left";
      /** The Friend who ended the Friendship, or deleted themselves. */
      readonly subjectId: string;
      readonly details: typeof FriendDetails.Type;
    };

/** A Notification to leave `userId`, because `causedBy` acted. */
type NewNotification = Subject & {
  readonly userId: string;
  readonly causedBy: string;
};

const leave = (queries: Queries, notification: NewNotification) =>
  notification.userId === notification.causedBy
    ? Effect.void
    : queries.leave({
        details: "details" in notification ? notification.details : null,
        kind: notification.kind,
        subjectId: notification.subjectId,
        userId: notification.userId,
      });

// The list applies the same filter as the delete: a change that hides a
// subject may commit between the two (READ COMMITTED).
const list = Effect.fn("Notifications.list")(function* list(
  queries: Queries,
  userId: string
) {
  yield* queries.deleteExpiredAndHidden(userId);

  return yield* queries.list(userId);
});

const failUnlessFound = (found: boolean) =>
  found ? Effect.void : Effect.fail(NotificationNotFound.make({}));

/**
 * In-app Notifications. Another module leaves one with `leave`; a User reads,
 * marks read and deletes theirs. Listing first deletes theirs that expired or
 * whose subject they can no longer see (ADR 0016), and the unread count
 * applies the same filter.
 */
export class Notifications extends Context.Service<
  Notifications,
  {
    readonly leave: (notification: NewNotification) => Effect.Effect<void>;
    readonly list: (
      userId: string
    ) => Effect.Effect<readonly (typeof Notification.Type)[]>;
    readonly unreadCount: (
      userId: string
    ) => Effect.Effect<typeof UnreadCount.Type>;
    readonly markRead: (
      userId: string,
      id: string
    ) => Effect.Effect<void, typeof NotificationNotFound.Type>;
    readonly markAllRead: (userId: string) => Effect.Effect<void>;
    readonly remove: (
      userId: string,
      id: string
    ) => Effect.Effect<void, typeof NotificationNotFound.Type>;
    readonly removeRead: (userId: string) => Effect.Effect<void>;
  }
>()("@zenvie/server/notifications/Notifications") {
  static readonly layer = Layer.effect(
    Notifications,
    Effect.gen(function* layer() {
      const queries = yield* makeNotificationsQueries;
      const sql = yield* SqlClient.SqlClient;

      return Notifications.of({
        leave: (notification) =>
          leave(queries, notification).pipe(
            Effect.withSpan("Notifications.leave")
          ),
        list: (userId) => list(queries, userId).pipe(inTransaction(sql)),
        markAllRead: (userId) =>
          queries
            .markAllRead(userId)
            .pipe(Effect.withSpan("Notifications.markAllRead")),
        markRead: (userId, id) =>
          queries
            .markRead({ id, userId })
            .pipe(
              Effect.flatMap(failUnlessFound),
              Effect.withSpan("Notifications.markRead")
            ),
        remove: (userId, id) =>
          queries
            .remove({ id, userId })
            .pipe(
              Effect.flatMap(failUnlessFound),
              Effect.withSpan("Notifications.remove")
            ),
        removeRead: (userId) =>
          queries
            .removeRead(userId)
            .pipe(Effect.withSpan("Notifications.removeRead")),
        unreadCount: (userId) =>
          queries.unreadCount(userId).pipe(
            Effect.map((count) => UnreadCount.make({ count })),
            Effect.withSpan("Notifications.unreadCount")
          ),
      });
    })
  );
}
