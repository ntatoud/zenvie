import { Effect, Option, Schema } from "effect";
import { SqlSchema } from "effect/sql";
import { sql } from "kysely";
import type { ExpressionBuilder, Kysely } from "kysely";

import { NotificationKind } from "@zenvie/contracts/notifications/notification";
import { PictureHash } from "@zenvie/contracts/profile-pictures/profile-picture";
import { executor } from "@zenvie/effect-kysely/kysely";

import { countColumn, db, makeCountRows } from "#/modules/database/index.ts";

type Tables = typeof db extends Kysely<infer Schema> ? Schema : never;

type NotificationsTable = ExpressionBuilder<Tables, "notifications">;

/** Past it, a Notification is deleted on its User's next list. */
const expiry = sql<Date>`now() - interval '90 days'`;

/**
 * Whether the User can still see what the Notification is about (ADR 0016):
 * for a new Friend, while they are still Friends. A kind this does not know
 * is never visible.
 */
const isVisible = (eb: NotificationsTable) =>
  eb.and([
    eb("notifications.kind", "=", "new-friend"),
    eb.exists(
      eb
        .selectFrom("friendships")
        .select("friendships.firstUserId")
        .where((friendship) =>
          friendship.or([
            friendship.and([
              friendship(
                "friendships.firstUserId",
                "=",
                friendship.ref("notifications.userId")
              ),
              friendship(
                "friendships.secondUserId",
                "=",
                friendship.ref("notifications.subjectId")
              ),
            ]),
            friendship.and([
              friendship(
                "friendships.firstUserId",
                "=",
                friendship.ref("notifications.subjectId")
              ),
              friendship(
                "friendships.secondUserId",
                "=",
                friendship.ref("notifications.userId")
              ),
            ]),
          ])
        )
    ),
  ]);

/** A listed Notification of a new Friend, as one row. */
const NewFriendRow = Schema.Struct({
  displayName: Schema.String,
  friendId: Schema.String,
  handle: Schema.String,
  id: Schema.String,
  kind: NotificationKind.pick(["new-friend"]),
  pictureHash: PictureHash,
  read: Schema.Boolean,
  updatedAt: Schema.DateTimeUtcFromDate,
});

const OwnedNotification = Schema.Struct({
  id: Schema.String,
  userId: Schema.String,
});

const NewNotification = Schema.Struct({
  kind: NotificationKind,
  subjectId: Schema.String,
  userId: Schema.String,
});

export const makeNotificationsQueries = Effect.gen(
  function* makeNotificationsQueries() {
    const execute = yield* executor;
    const countRows = yield* makeCountRows;

    // An unread one of the same kind and subject is moved to the top, never
    // repeated; a read one stays as it is, and a new one joins it.
    const leave = SqlSchema.void({
      Request: NewNotification,
      execute: (notification) =>
        execute(
          db
            .insertInto("notifications")
            .values(notification)
            .onConflict((conflict) =>
              conflict
                .columns(["userId", "kind", "subjectId"])
                .where("readAt", "is", null)
                .doUpdateSet({ updatedAt: sql`now()` })
            )
        ),
    });

    const deleteExpiredAndHidden = SqlSchema.void({
      Request: Schema.String,
      execute: (userId) =>
        execute(
          db
            .deleteFrom("notifications")
            .where("userId", "=", userId)
            .where((eb) =>
              eb.or([eb("updatedAt", "<", expiry), eb.not(isVisible(eb))])
            )
        ),
    });

    const listNewFriends = SqlSchema.findAll({
      Request: Schema.String,
      Result: NewFriendRow,
      execute: (userId) =>
        execute(
          db
            .selectFrom("notifications")
            .innerJoin("users", "users.id", "notifications.subjectId")
            .select([
              "notifications.id",
              "notifications.kind",
              "notifications.updatedAt",
              sql<boolean>`notifications.read_at is not null`.as("read"),
              "users.id as friendId",
              "users.displayName",
              "users.handle",
              "users.pictureHash",
            ])
            .where("notifications.userId", "=", userId)
            .where("notifications.kind", "=", "new-friend")
            .orderBy("notifications.updatedAt", "desc")
            .orderBy("notifications.id", "desc")
        ),
    });

    const markRead = SqlSchema.findOneOption({
      Request: OwnedNotification,
      Result: Schema.Struct({ id: Schema.String }),
      execute: ({ id, userId }) =>
        execute(
          db
            .updateTable("notifications")
            // An unread one keeps its time; a read one is never changed.
            .set({ readAt: sql`coalesce(read_at, now())` })
            .where("id", "=", id)
            .where("userId", "=", userId)
            .returning("id")
        ),
    });

    const markAllRead = SqlSchema.void({
      Request: Schema.String,
      execute: (userId) =>
        execute(
          db
            .updateTable("notifications")
            .set({ readAt: sql`now()` })
            .where("userId", "=", userId)
            .where("readAt", "is", null)
        ),
    });

    const remove = SqlSchema.findOneOption({
      Request: OwnedNotification,
      Result: Schema.Struct({ id: Schema.String }),
      execute: ({ id, userId }) =>
        execute(
          db
            .deleteFrom("notifications")
            .where("id", "=", id)
            .where("userId", "=", userId)
            .returning("id")
        ),
    });

    const removeRead = SqlSchema.void({
      Request: Schema.String,
      execute: (userId) =>
        execute(
          db
            .deleteFrom("notifications")
            .where("userId", "=", userId)
            .where("readAt", "is not", null)
        ),
    });

    return {
      deleteExpiredAndHidden: (userId: string) =>
        deleteExpiredAndHidden(userId).pipe(Effect.orDie),
      leave: (notification: typeof NewNotification.Type) =>
        leave(notification).pipe(Effect.orDie),
      listNewFriends: (userId: string) =>
        listNewFriends(userId).pipe(Effect.orDie),
      markAllRead: (userId: string) => markAllRead(userId).pipe(Effect.orDie),
      markRead: (owned: typeof OwnedNotification.Type) =>
        markRead(owned).pipe(Effect.map(Option.isSome), Effect.orDie),
      remove: (owned: typeof OwnedNotification.Type) =>
        remove(owned).pipe(Effect.map(Option.isSome), Effect.orDie),
      removeRead: (userId: string) => removeRead(userId).pipe(Effect.orDie),
      // The filter of the list, without its deletes.
      unreadCount: (userId: string) =>
        countRows(
          db
            .selectFrom("notifications")
            .select(countColumn)
            .where("userId", "=", userId)
            .where("readAt", "is", null)
            .where("updatedAt", ">=", expiry)
            .where(isVisible)
        ),
    };
  }
);
