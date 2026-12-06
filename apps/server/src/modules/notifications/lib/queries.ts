import { Effect, Option, Schema } from "effect";
import { SqlSchema } from "effect/sql";
import { sql } from "kysely";
import type { Expression, ExpressionBuilder, Kysely } from "kysely";

import {
  Notification,
  NotificationKind,
} from "@zenvie/contracts/notifications/notification";
import { executor } from "@zenvie/effect-kysely/kysely";

import { seenBy } from "#/modules/audiences/index.ts";
import { countColumn, db, makeCountRows } from "#/modules/database/index.ts";

type Tables = typeof db extends Kysely<infer Schema> ? Schema : never;

type NotificationsTable = ExpressionBuilder<Tables, "notifications">;

/** Past it, a Notification is deleted on its User's next list. */
const expiry = sql<Date>`now() - interval '90 days'`;

/** Whether the Users `one` and `other` are Friends, either way round. */
const areFriends = (
  eb: NotificationsTable,
  one: Expression<string>,
  other: Expression<string>
) =>
  eb.exists(
    eb
      .selectFrom("friendships")
      .select("friendships.firstUserId")
      .where((friendship) =>
        friendship.or([
          friendship.and([
            friendship("friendships.firstUserId", "=", one),
            friendship("friendships.secondUserId", "=", other),
          ]),
          friendship.and([
            friendship("friendships.firstUserId", "=", other),
            friendship("friendships.secondUserId", "=", one),
          ]),
        ])
      )
  );

/** Whether the Wishlist `subjectId` is live, its Owner a Friend, and its Audience lets the User in. */
const seesWishlist = (eb: NotificationsTable) =>
  eb.exists(
    eb
      .selectFrom("wishlists")
      .select("wishlists.id")
      .whereRef("wishlists.id", "=", "notifications.subjectId")
      .where("wishlists.deletedAt", "is", null)
      .where((wishlist) =>
        wishlist.and([
          areFriends(
            eb,
            eb.ref("notifications.userId"),
            wishlist.ref("wishlists.ownerId")
          ),
          seenBy(eb.ref("notifications.userId"))(wishlist),
        ])
      )
  );

/** Whether the Notification's User still holds a Reservation on the Wish `subjectId`. */
const holdsReservation = (eb: NotificationsTable) =>
  eb.exists(
    eb
      .selectFrom("reservations")
      .select("reservations.wishId")
      .whereRef("reservations.wishId", "=", "notifications.subjectId")
      .whereRef("reservations.userId", "=", "notifications.userId")
  );

/**
 * Whether the User can still see what it is about (ADR 0016): a new Friend
 * while still Friends, a shared Wishlist as on its page, a changed Wish while
 * its Reservation is held. A loss
 * points at Reserved and stays; an unknown kind is never visible.
 */
const isVisible = (eb: NotificationsTable) =>
  eb.or([
    eb.and([
      eb("notifications.kind", "=", "new-friend"),
      areFriends(
        eb,
        eb.ref("notifications.userId"),
        eb.ref("notifications.subjectId")
      ),
    ]),
    eb.and([
      eb("notifications.kind", "=", "shared-wishlist"),
      seesWishlist(eb),
    ]),
    eb.and([
      eb("notifications.kind", "in", ["wish-changed", "wish-archived"]),
      holdsReservation(eb),
    ]),
    eb("notifications.kind", "in", [
      "wish-deleted",
      "wishlist-deleted",
      "reservations-cancelled",
      "friend-left",
    ]),
  ]);

/** The User in table `alias`, as the web app shows them. */
const userCard = (alias: "owners" | "users") => {
  const user = sql.table(alias);

  return sql`jsonb_build_object('id', ${user}.id, 'displayName', ${user}.display_name, 'handle', ${user}.handle, 'pictureHash', ${user}.picture_hash)`;
};

/**
 * A listed Notification as one row: its kind, and what it is worded from,
 * which a new Friend reads live and the other kinds keep in `details`.
 */
const NotificationRow = Schema.Struct({
  details: Schema.Record(Schema.String, Schema.Unknown),
  id: Schema.String,
  kind: Schema.String,
  read: Schema.Boolean,
  updatedAt: Schema.Date,
});

const decodeNotification = Schema.decodeUnknownEffect(Notification);

/** The row as the contract's Notification: its details spread into it. */
const toNotification = ({ details, ...row }: typeof NotificationRow.Type) =>
  decodeNotification({ ...row, ...details });

const OwnedNotification = Schema.Struct({
  id: Schema.String,
  userId: Schema.String,
});

const NewNotification = Schema.Struct({
  details: Schema.NullOr(Schema.Unknown),
  kind: NotificationKind,
  subjectId: Schema.String,
  userId: Schema.String,
});

export const makeNotificationsQueries = Effect.gen(
  function* makeNotificationsQueries() {
    const execute = yield* executor;
    const countRows = yield* makeCountRows;

    // An unread one of the same kind and subject is moved to the top and
    // takes the new details, never repeated; a read one stays as it is, and a
    // new one joins it.
    const leave = SqlSchema.void({
      Request: NewNotification,
      execute: ({ details, ...notification }) =>
        execute(
          db
            .insertInto("notifications")
            .values({
              ...notification,
              details:
                details === null
                  ? null
                  : sql`${JSON.stringify(details)}::jsonb`,
            })
            .onConflict((conflict) =>
              conflict
                .columns(["userId", "kind", "subjectId"])
                .where("readAt", "is", null)
                .doUpdateSet((eb) => ({
                  details: eb.ref("excluded.details"),
                  updatedAt: sql`now()`,
                }))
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

    // A new Friend and a shared Wishlist are read live, as they are now.
    const list = SqlSchema.findAll({
      Request: Schema.String,
      Result: NotificationRow,
      execute: (userId) =>
        execute(
          db
            .selectFrom("notifications")
            .leftJoin("users", (join) =>
              join
                .onRef("users.id", "=", "notifications.subjectId")
                .on("notifications.kind", "=", "new-friend")
            )
            .leftJoin("wishlists", (join) =>
              join
                .onRef("wishlists.id", "=", "notifications.subjectId")
                .on("notifications.kind", "=", "shared-wishlist")
            )
            .leftJoin("users as owners", "owners.id", "wishlists.ownerId")
            .select([
              "notifications.id",
              "notifications.kind",
              "notifications.updatedAt",
              sql<boolean>`notifications.read_at is not null`.as("read"),
              sql`case
                when users.id is not null then jsonb_build_object('friend', ${userCard("users")})
                when owners.id is not null then jsonb_build_object('owner', ${userCard("owners")}, 'wishlist', jsonb_build_object('id', wishlists.id, 'name', wishlists.name))
                else coalesce(notifications.details, '{}'::jsonb)
              end`.as("details"),
            ])
            .where("notifications.userId", "=", userId)
            .where(isVisible)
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
      list: (userId: string) =>
        list(userId).pipe(
          Effect.flatMap(Effect.forEach(toNotification)),
          Effect.orDie
        ),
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
