import { Effect, Schema } from "effect";
import { SqlSchema } from "effect/sql";
import { sql } from "kysely";

import { ExportedReservation } from "@zenvie/contracts/auth/data-export";
import { ArchiveReason } from "@zenvie/contracts/wishlists/archived-wish";
import { MyReservation } from "@zenvie/contracts/wishlists/reservation";
import { executor } from "@zenvie/effect-kysely/kysely";

import { seenBy } from "#/modules/audiences/index.ts";
import { db } from "#/modules/database/index.ts";
import { updatedSinceReserved } from "#/modules/reservations/lib/fragments.ts";

const ByUser = Schema.Struct({ userId: Schema.String, wishId: Schema.String });

const Written = Schema.Struct({
  ...ByUser.fields,
  comment: Schema.NullOr(Schema.String),
});

/** A Secret Wish: one a Friend added, which its Owner never learns of. */
const secret = sql<boolean>`wishes.added_by_id is not null`.as("secret");

/**
 * Every Reservation of `userId`, with its Wish, its Wishlist and their
 * Owner, ordered for the Reserved page.
 */
const reservedByQuery = (userId: string) =>
  db
    .selectFrom("reservations")
    .innerJoin("wishes", "wishes.id", "reservations.wishId")
    .innerJoin("wishlists", "wishlists.id", "wishes.wishlistId")
    .innerJoin("users", "users.id", "wishlists.ownerId")
    .select((eb) => [
      "wishes.archiveReason",
      "reservations.comment",
      "wishlists.currency",
      "wishes.note",
      "users.displayName as ownerDisplayName",
      "users.handle as ownerHandle",
      "users.id as ownerId",
      "wishes.price",
      secret,
      "wishes.title",
      updatedSinceReserved,
      "wishes.url",
      eb("wishes.deletedAt", "is not", null).as("wishDeleted"),
      "wishes.id as wishId",
      eb("wishlists.deletedAt", "is not", null).as("wishlistDeleted"),
      "wishlists.name as wishlistName",
    ])
    .where("reservations.userId", "=", userId)
    .orderBy("users.displayName")
    .orderBy("users.id")
    // Active first, then archived, then deleted.
    .orderBy(
      sql`case when wishes.deleted_at is not null or wishlists.deleted_at is not null then 2 when wishes.archived_at is not null then 1 else 0 end`
    )
    .orderBy("reservations.createdAt", "desc")
    .orderBy("wishes.id", "desc");

/** The queries that read a Wish and the Reservation on it. */
const makeReservationReadQueries = Effect.gen(
  function* makeReservationReadQueries() {
    const execute = yield* executor;

    // A live Wish on a live Wishlist: its Owner, whether it is archived or a
    // Secret Wish, and who added it then, who reserved it, and whether the
    // Wishlist's Audience holds `userId`.
    const liveWish = SqlSchema.findOneOption({
      Request: ByUser,
      Result: Schema.Struct({
        addedById: Schema.NullOr(Schema.String),
        archived: Schema.Boolean,
        ownerId: Schema.String,
        reserverId: Schema.NullOr(Schema.String),
        secret: Schema.Boolean,
        seen: Schema.Boolean,
      }),
      execute: ({ userId, wishId }) =>
        execute(
          db
            .selectFrom("wishes")
            .innerJoin("wishlists", "wishlists.id", "wishes.wishlistId")
            .leftJoin("reservations", "reservations.wishId", "wishes.id")
            .select((eb) => [
              "wishes.addedById",
              eb("wishes.archivedAt", "is not", null).as("archived"),
              "wishlists.ownerId",
              "reservations.userId as reserverId",
              secret,
              seenBy(userId)(eb).as("seen"),
            ])
            .where("wishes.id", "=", wishId)
            .where("wishes.deletedAt", "is", null)
            .where("wishlists.deletedAt", "is", null)
        ),
    });

    // The User's Reservation of a Wish, and whether the Wish or its Wishlist
    // is deleted.
    const reservationOf = SqlSchema.findOneOption({
      Request: ByUser,
      Result: Schema.Struct({ gone: Schema.Boolean }),
      execute: ({ userId, wishId }) =>
        execute(
          db
            .selectFrom("reservations")
            .innerJoin("wishes", "wishes.id", "reservations.wishId")
            .innerJoin("wishlists", "wishlists.id", "wishes.wishlistId")
            .select((eb) =>
              eb
                .or([
                  eb("wishes.deletedAt", "is not", null),
                  eb("wishlists.deletedAt", "is not", null),
                ])
                .as("gone")
            )
            .where("reservations.wishId", "=", wishId)
            .where("reservations.userId", "=", userId)
        ),
    });

    return {
      liveWish: (byUser: typeof ByUser.Type) =>
        liveWish(byUser).pipe(Effect.orDie),
      reservationOf: (byUser: typeof ByUser.Type) =>
        reservationOf(byUser).pipe(Effect.orDie),
    };
  }
);

const makeReservationWriteQueries = Effect.gen(
  function* makeReservationWriteQueries() {
    const execute = yield* executor;

    // The primary key settles a race: of two inserts, one writes no row.
    const insert = SqlSchema.findOneOption({
      Request: Written,
      Result: MyReservation,
      execute: (values) =>
        execute(
          db
            .insertInto("reservations")
            .values(values)
            .onConflict((conflict) => conflict.column("wishId").doNothing())
            .returning(["wishId", "comment"])
        ),
    });

    // A Secret Wish's creator reserves it as it is created: no other
    // Reservation can exist yet.
    const reserveNew = SqlSchema.void({
      Request: ByUser,
      execute: ({ userId, wishId }) =>
        execute(
          db
            .insertInto("reservations")
            .values({ comment: null, userId, wishId })
        ),
    });

    const updateComment = SqlSchema.findOneOption({
      Request: Written,
      Result: MyReservation,
      execute: ({ comment, userId, wishId }) =>
        execute(
          db
            .updateTable("reservations")
            .set({ comment, updatedAt: new Date() })
            .where("wishId", "=", wishId)
            .where("userId", "=", userId)
            .returning(["wishId", "comment"])
        ),
    });

    const remove = SqlSchema.findOneOption({
      Request: ByUser,
      Result: Schema.Struct({ wishId: Schema.String }),
      execute: ({ userId, wishId }) =>
        execute(
          db
            .deleteFrom("reservations")
            .where("wishId", "=", wishId)
            .where("userId", "=", userId)
            .returning("wishId")
        ),
    });

    return {
      insert: (values: typeof Written.Type) =>
        insert(values).pipe(Effect.orDie),
      remove: (byUser: typeof ByUser.Type) => remove(byUser).pipe(Effect.orDie),
      reserveNew: (byUser: typeof ByUser.Type) =>
        reserveNew(byUser).pipe(Effect.orDie),
      updateComment: (values: typeof Written.Type) =>
        updateComment(values).pipe(Effect.orDie),
    };
  }
);

/** The queries of the Reservations a User holds. */
const makeReservedQueries = Effect.gen(function* makeReservedQueries() {
  const execute = yield* executor;

  // Every Reservation of the User, whatever became of its Wish: the Wish
  // and its Wishlist as they are, deleted or archived ones included.
  const reservedBy = SqlSchema.findAll({
    Request: Schema.String,
    Result: Schema.Struct({
      archiveReason: Schema.NullOr(ArchiveReason),
      comment: Schema.NullOr(Schema.String),
      currency: Schema.String,
      note: Schema.NullOr(Schema.String),
      ownerDisplayName: Schema.String,
      ownerHandle: Schema.String,
      ownerId: Schema.String,
      price: Schema.NullOr(Schema.Finite),
      secret: Schema.Boolean,
      title: Schema.String,
      updatedSinceReserved: Schema.Boolean,
      url: Schema.NullOr(Schema.String),
      wishDeleted: Schema.Boolean,
      wishId: Schema.String,
      wishlistDeleted: Schema.Boolean,
      wishlistName: Schema.String,
    }),
    execute: (userId) => execute(reservedByQuery(userId)),
  });

  // Only the User's own Reservations: never another's, even on a Secret
  // Wish the User added.
  const exportedBy = SqlSchema.findAll({
    Request: Schema.String,
    Result: ExportedReservation,
    execute: (userId) =>
      execute(
        db
          .selectFrom("reservations")
          .innerJoin("wishes", "wishes.id", "reservations.wishId")
          .innerJoin("wishlists", "wishlists.id", "wishes.wishlistId")
          .innerJoin("users", "users.id", "wishlists.ownerId")
          .select((eb) => [
            eb("wishes.archivedAt", "is not", null).as("archived"),
            "reservations.comment",
            eb
              .or([
                eb("wishes.deletedAt", "is not", null),
                eb("wishlists.deletedAt", "is not", null),
              ])
              .as("deleted"),
            "users.handle as ownerHandle",
            "reservations.createdAt as reservedAt",
            "wishes.title as wishTitle",
          ])
          .where("reservations.userId", "=", userId)
          .orderBy("reservations.createdAt")
          .orderBy("wishes.id")
      ),
  });

  return {
    /** The User's Reservations, as their data export lists them. */
    exportedBy: (userId: string) => exportedBy(userId).pipe(Effect.orDie),
    reservedBy: (userId: string) => reservedBy(userId).pipe(Effect.orDie),
  };
});

/**
 * The queries of Reservations. A SqlError, or a row that does not decode, is
 * a defect.
 */
export const makeReservationQueries = Effect.gen(
  function* makeReservationQueries() {
    return {
      ...(yield* makeReservationReadQueries),
      ...(yield* makeReservationWriteQueries),
      ...(yield* makeReservedQueries),
    };
  }
);
