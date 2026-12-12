import { Effect, Option, Schema } from "effect";
import { SqlSchema } from "effect/sql";
import { sql } from "kysely";
import type { ExpressionBuilder, Kysely } from "kysely";

import {
  Notification,
  NotificationKind,
} from "@zenvie/contracts/notifications/notification";
import { executor } from "@zenvie/effect-kysely/kysely";

import { areFriends, friendSees } from "#/modules/audiences/index.ts";
import { countColumn, db, makeCountRows } from "#/modules/database/index.ts";
import { makePictureUrls } from "#/modules/profile-pictures/index.ts";
import { reserverIdOf } from "#/modules/reservations/index.ts";

type Tables = typeof db extends Kysely<infer Schema> ? Schema : never;

type NotificationsTable = ExpressionBuilder<Tables, "notifications">;

const expiry = sql<Date>`now() - interval '90 days'`;

const seesWishlist = (eb: NotificationsTable) =>
  eb.exists(
    eb
      .selectFrom("wishlists")
      .select("wishlists.id")
      .whereRef("wishlists.id", "=", "notifications.subjectId")
      .where("wishlists.deletedAt", "is", null)
      .where(friendSees(eb.ref("notifications.userId")))
  );

const reservesSecretWish = (eb: NotificationsTable) =>
  eb.exists(
    eb
      .selectFrom("wishes")
      .innerJoin("wishlists", "wishlists.id", "wishes.wishlistId")
      .select("wishes.id")
      .whereRef("wishes.id", "=", "notifications.subjectId")
      .whereRef("wishes.addedById", "=", "notifications.userId")
      .where((wish) =>
        wish("notifications.userId", "<>", reserverIdOf(wish.ref("wishes.id")))
      )
      .where("wishes.deletedAt", "is", null)
      .where("wishlists.deletedAt", "is", null)
      .where(friendSees(eb.ref("notifications.userId")))
  );

const holdsReservation = (eb: NotificationsTable) =>
  eb(
    "notifications.userId",
    "=",
    reserverIdOf(eb.ref("notifications.subjectId"))
  );

const contributes = (eb: NotificationsTable) =>
  eb.exists(
    eb
      .selectFrom("contributions")
      .select("contributions.userId")
      .whereRef("contributions.wishId", "=", "notifications.subjectId")
      .whereRef("contributions.userId", "=", "notifications.userId")
  );

const hasPendingRequest = (eb: NotificationsTable) =>
  eb.exists(
    eb
      .selectFrom("friendRequests")
      .select("friendRequests.requesterId")
      .whereRef("friendRequests.requesterId", "=", "notifications.subjectId")
      .whereRef("friendRequests.recipientId", "=", "notifications.userId")
      .where("friendRequests.declinedAt", "is", null)
  );

const isVisible = (eb: NotificationsTable) =>
  eb.or([
    eb.and([
      eb("notifications.kind", "=", "friend-request"),
      hasPendingRequest(eb),
    ]),
    eb.and([
      eb("notifications.kind", "in", ["new-friend", "friend-request-accepted"]),
      areFriends(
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
      eb.or([holdsReservation(eb), contributes(eb)]),
    ]),
    eb.and([
      eb("notifications.kind", "in", [
        "contribution-added",
        "contribution-withdrawn",
      ]),
      holdsReservation(eb),
    ]),
    eb("notifications.kind", "in", [
      "wish-deleted",
      "wishlist-deleted",
      "reservations-cancelled",
      "friend-left",
      "contribution-cancelled",
    ]),
  ]);

const userCard = (alias: "owners" | "reservers" | "users") => {
  const user = sql.table(alias);

  return sql`jsonb_build_object('id', ${user}.id, 'displayName', ${user}.display_name, 'handle', ${user}.handle, 'pictureHash', ${user}.picture_hash)`;
};

const NotificationRow = Schema.Struct({
  details: Schema.Record(Schema.String, Schema.Unknown),
  id: Schema.String,
  kind: Schema.String,
  read: Schema.Boolean,
  updatedAt: Schema.Date,
});

const decodeNotification = Schema.decodeUnknownEffect(Notification);

const isUserCard = Schema.is(
  Schema.Struct({
    id: Schema.String,
    pictureHash: Schema.NullOr(Schema.String),
  })
);

const USER_CARDS = new Set(["friend", "owner", "requester", "reserver"]);

const ABOUT_A_USER = [
  "new-friend",
  "friend-request",
  "friend-request-accepted",
] as const;

const REVIVED: ReadonlySet<string> = new Set([
  "secret-wish-reserved",
  "friend-request",
  "friend-request-accepted",
]);

type PictureUrls = Effect.Success<typeof makePictureUrls>;

const toNotification =
  ({ withPictureUrl }: PictureUrls) =>
  ({ details, ...row }: typeof NotificationRow.Type) =>
    decodeNotification({
      ...row,
      ...Object.fromEntries(
        Object.entries(details).map(([key, value]) => [
          key,
          USER_CARDS.has(key) && isUserCard(value)
            ? withPictureUrl(value)
            : value,
        ])
      ),
    });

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
    const pictureUrls = yield* makePictureUrls;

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

    const leave = (notification: typeof NewNotification.Type) =>
      REVIVED.has(notification.kind)
        ? revive(notification).pipe(
            Effect.flatMap((revived) =>
              revived.length === 0 ? upsert(notification) : Effect.void
            )
          )
        : upsert(notification);

    // WARNING: the lock lets a revive under way commit first; the delete then judges the rows from a fresh snapshot.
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
                .on("notifications.kind", "in", ABOUT_A_USER)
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
            .leftJoin("users as reservers", (join) =>
              join.on((eb) =>
                eb("reservers.id", "=", reserverIdOf(eb.ref("wishes.id")))
              )
            )
            .select([
              "notifications.id",
              "notifications.kind",
              "notifications.updatedAt",
              sql<boolean>`notifications.read_at is not null`.as("read"),
              sql`case
                when users.id is not null then jsonb_build_object(case when notifications.kind = 'friend-request' then 'requester' else 'friend' end, ${userCard("users")})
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
          Effect.flatMap(Effect.forEach(toNotification(pictureUrls))),
          Effect.orDie
        ),
      markAllRead: (userId: string) => markAllRead(userId).pipe(Effect.orDie),
      markRead: (owned: typeof OwnedNotification.Type) =>
        markRead(owned).pipe(Effect.map(Option.isSome), Effect.orDie),
      remove: (owned: typeof OwnedNotification.Type) =>
        remove(owned).pipe(Effect.map(Option.isSome), Effect.orDie),
      removeRead: (userId: string) => removeRead(userId).pipe(Effect.orDie),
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
