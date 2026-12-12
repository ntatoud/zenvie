import { Context, Effect, Layer } from "effect";
import { SqlClient } from "effect/sql";

import {
  NotificationNotFound,
  UnreadCount,
} from "@zenvie/contracts/notifications/notification";
import type {
  ContributionCancelledDetails,
  ContributionDetails,
  FriendDetails,
  WishArchivedDetails,
  WishDetails,
  WishlistDetails,
} from "@zenvie/contracts/notifications/notification";

import { inTransaction } from "#/modules/database/index.ts";
import { makeNotificationsQueries } from "#/modules/notifications/lib/queries.ts";

type Queries = Effect.Success<typeof makeNotificationsQueries>;

export type WishSubject =
  | {
      readonly kind: "wish-changed" | "wish-deleted";
      readonly details: typeof WishDetails.Type;
    }
  | {
      readonly kind: "wish-archived";
      readonly details: typeof WishArchivedDetails.Type;
    };

type Subject =
  | {
      readonly kind:
        | "new-friend"
        | "friend-request"
        | "friend-request-accepted"
        | "shared-wishlist"
        | "secret-wish-reserved";
      readonly subjectId: string;
    }
  | (WishSubject & {
      readonly subjectId: string;
    })
  | {
      readonly kind: "wishlist-deleted";
      readonly subjectId: string;
      readonly details: typeof WishlistDetails.Type;
    }
  | {
      readonly kind: "reservations-cancelled" | "friend-left";
      readonly subjectId: string;
      readonly details: typeof FriendDetails.Type;
    }
  | {
      readonly kind: "contribution-added" | "contribution-withdrawn";
      readonly subjectId: string;
      readonly details: typeof ContributionDetails.Type;
    }
  | {
      readonly kind: "contribution-cancelled";
      readonly subjectId: string;
      readonly details: typeof ContributionCancelledDetails.Type;
    };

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

const list = Effect.fn("Notifications.list")(function* list(
  queries: Queries,
  userId: string
) {
  yield* queries.deleteExpiredAndHidden(userId);

  return yield* queries.list(userId);
});

const failUnlessFound = (found: boolean) =>
  found ? Effect.void : Effect.fail(NotificationNotFound.make({}));

const makeNotifications = Effect.gen(function* makeNotifications() {
  const queries = yield* makeNotificationsQueries;
  const sql = yield* SqlClient.SqlClient;

  return {
    leave: (notification: NewNotification) =>
      leave(queries, notification).pipe(Effect.withSpan("Notifications.leave")),
    list: (userId: string) => list(queries, userId).pipe(inTransaction(sql)),
    markAllRead: (userId: string) =>
      queries
        .markAllRead(userId)
        .pipe(Effect.withSpan("Notifications.markAllRead")),
    markRead: (userId: string, id: string) =>
      queries
        .markRead({ id, userId })
        .pipe(
          Effect.flatMap(failUnlessFound),
          Effect.withSpan("Notifications.markRead")
        ),
    remove: (userId: string, id: string) =>
      queries
        .remove({ id, userId })
        .pipe(
          Effect.flatMap(failUnlessFound),
          Effect.withSpan("Notifications.remove")
        ),
    removeRead: (userId: string) =>
      queries
        .removeRead(userId)
        .pipe(Effect.withSpan("Notifications.removeRead")),
    unreadCount: (userId: string) =>
      queries.unreadCount(userId).pipe(
        Effect.map((count) => UnreadCount.make({ count })),
        Effect.withSpan("Notifications.unreadCount")
      ),
  };
});

/**
 * In-app Notifications. Another module leaves one with `leave`; a User reads,
 * marks read and deletes theirs. Listing first deletes theirs that expired or
 * whose subject they can no longer see (ADR 0016), and the unread count
 * applies the same filter.
 */
export class Notifications extends Context.Service<Notifications>()(
  "@zenvie/server/notifications/Notifications",
  {
    make: makeNotifications,
  }
) {
  static readonly layer = Layer.effect(Notifications, makeNotifications);
}
