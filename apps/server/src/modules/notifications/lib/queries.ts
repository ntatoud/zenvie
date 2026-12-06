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

/**
 * Whether the Secret Wish `subjectId` is still one the User added, live on a
 * live Wishlist of a Friend whose Audience holds them, and reserved by someone
 * else.
 */
const reservesSecretWish = (eb: NotificationsTable) =>
  eb.exists(
    eb
      .selectFrom("wishes")
      .innerJoin("wishlists", "wishlists.id", "wishes.wishlistId")
      .innerJoin("reservations", "reservations.wishId", "wishes.id")
      .select("wishes.id")
      .whereRef("wishes.id", "=", "notifications.subjectId")
      .whereRef("wishes.addedById", "=", "notifications.userId")
      .whereRef("reservations.userId", "<>", "notifications.userId")
      .where("wishes.deletedAt", "is", null)
      .where("wishlists.deletedAt", "is", null)
      .where((wish) =>
        wish.and([
          areFriends(
            eb,
            eb.ref("notifications.userId"),
            wish.ref("wishlists.ownerId")
          ),
          seenBy(eb.ref("notifications.userId"))(wish),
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
 * Whether the User can still see what it is about (ADR 0016): a new Friend,
 * a shared Wishlist, a Secret Wish reserved or a changed Wish while it holds.
 * A loss points at Reserved and stays; an unknown kind is never visible.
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
      eb("notifications.kind", "=", "secret-wish-reserved"),
      reservesSecretWish(eb),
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
const userCard = (alias: "owners" | "reservers" | "users") => {
  const user = sql.table(alias);

  return sql`jsonb_build_object('id', ${user}.id, 'displayName', ${user}.display_name, 'handle', ${user}.handle, 'pictureHash', ${user}.picture_hash)`;
};

/**
 * A listed Notification as one row: its kind, and what it is worded from,
 * which a new Friend, a shared Wishlist and a Secret Wish reserved read live,
 * and the other kinds keep in `details`.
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
    const upsert = SqlSchema.void({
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

    // One statement, whether the row is read or not: a markRead racing it
    // waits on the row's lock, so the Wish keeps one row.
    const revive = SqlSchema.findAll({
      Request: NewNotification,
      Result: Schema.Struct({ id: Schema.String }),
      execute: ({ kind, subjectId, userId }) =>
        execute(
          db
            .updateTable("notifications")
            .set({ readAt: null, updatedAt: sql`now()` })
            .where("userId", "=", userId)
            .where("kind", "=", kind)
            .where("subjectId", "=", subjectId)
            .returning("id")
        ),
    });

    // A Secret Wish reserved is worded from the Wish as it is now, so a read
    // one would repeat a new one: it keeps one row per Wish, made unread and
    // moved to the top again.
    const leave = (notification: typeof NewNotification.Type) =>
      notification.kind === "secret-wish-reserved"
        ? revive(notification).pipe(
            Effect.flatMap((revived) =>
              revived.length === 0 ? upsert(notification) : Effect.void
            )
          )
        : upsert(notification);

    // Locks the User's rows, so a revive under way commits first, and the
    // delete after it, a statement of its own, judges them from a fresh
    // snapshot. A delete waiting on a row rechecks it from its old one.
    const lockAll = SqlSchema.void({
      Request: Schema.String,
      execute: (userId) =>
        execute(
          db
            .selectFrom("notifications")
            .select("id")
            .where("userId", "=", userId)
            .forUpdate()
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

    // A new Friend, a shared Wishlist and a Secret Wish reserved are read
    // live, as they are now.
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
            .leftJoin("wishes", (join) =>
              join
                .onRef("wishes.id", "=", "notifications.subjectId")
                .on("notifications.kind", "=", "secret-wish-reserved")
            )
            .leftJoin("wishlists as hosted", "hosted.id", "wishes.wishlistId")
            .leftJoin("users as hosts", "hosts.id", "hosted.ownerId")
            .leftJoin("reservations", "reservations.wishId", "wishes.id")
            .leftJoin(
              "users as reservers",
              "reservers.id",
              "reservations.userId"
            )
            .select([
              "notifications.id",
              "notifications.kind",
              "notifications.updatedAt",
              sql<boolean>`notifications.read_at is not null`.as("read"),
              sql`case
                when users.id is not null then jsonb_build_object('friend', ${userCard("users")})
                when owners.id is not null then jsonb_build_object('owner', ${userCard("owners")}, 'wishlist', jsonb_build_object('id', wishlists.id, 'name', wishlists.name))
                when reservers.id is not null then jsonb_build_object('owner', jsonb_build_object('handle', hosts.handle), 'reserver', ${userCard("reservers")}, 'wish', jsonb_build_object('title', wishes.title), 'wishlistId', hosted.id)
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
        lockAll(userId).pipe(
          Effect.andThen(deleteExpiredAndHidden(userId)),
          Effect.orDie
        ),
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
