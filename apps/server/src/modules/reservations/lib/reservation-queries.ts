import { Effect, Schema, Struct } from "effect";
import { SqlSchema } from "effect/sql";
import { sql } from "kysely";

import {
  ExportedReceivedContribution,
  ExportedReservation,
} from "@zenvie/contracts/auth/data-export";
import { ArchiveReason } from "@zenvie/contracts/wishlists/archived-wish";
import { MyReservation } from "@zenvie/contracts/wishlists/reservation";
import { executor } from "@zenvie/effect-kysely/kysely";

import { areFriends, friendSees } from "#/modules/audiences/index.ts";
import { db } from "#/modules/database/index.ts";
import {
  deleteOwn,
  reservationsOnWishlists,
} from "#/modules/reservations/lib/fragments.ts";

const ByUser = Schema.Struct({ userId: Schema.String, wishId: Schema.String });

const Written = Schema.Struct({
  ...ByUser.fields,
  comment: Schema.NullOr(Schema.String),
});

const Reserving = Schema.Struct({
  ...Written.fields,
  openToSharing: Schema.Boolean,
  purchasePrice: Schema.NullOr(Schema.Int),
});

const mine = ["wishId", "comment", "openToSharing", "purchasePrice"] as const;

const secret = sql<boolean>`wishes.added_by_id is not null`.as("secret");

const Reader = Schema.Struct({
  userId: Schema.String,
  withContributions: Schema.Boolean,
});

const reservedByQuery = ({ userId, withContributions }: typeof Reader.Type) =>
  reservationsOnWishlists()
    .innerJoin("users", "users.id", "wishlists.ownerId")
    .innerJoin("users as reservers", "reservers.id", "reservations.userId")
    .leftJoin("contributions", (join) =>
      join
        .onRef("contributions.wishId", "=", "reservations.wishId")
        .on("contributions.userId", "=", userId)
    )
    .select((eb) => [
      "wishes.archiveReason",
      eb
        .case()
        .when("contributions.userId", "is not", null)
        .then(eb.ref("contributions.comment"))
        .else(eb.ref("reservations.comment"))
        .end()
        .as("comment"),
      "contributions.amount as contributionAmount",
      eb("contributions.userId", "is not", null).as("contributed"),
      "wishlists.currency",
      "wishes.note",
      "users.displayName as ownerDisplayName",
      "users.handle as ownerHandle",
      "users.id as ownerId",
      "wishes.pictureHash",
      "wishes.price",
      "reservers.displayName as reserverDisplayName",
      "reservers.id as reserverId",
      secret,
      "wishes.title",
      sql<boolean>`wishes.content_updated_at > coalesce(contributions.created_at, reservations.created_at)`.as(
        "updatedSinceReserved"
      ),
      "wishes.url",
      eb("wishes.deletedAt", "is not", null).as("wishDeleted"),
      "wishes.id as wishId",
      eb("wishlists.deletedAt", "is not", null).as("wishlistDeleted"),
      "wishlists.name as wishlistName",
    ])
    .where((eb) =>
      withContributions
        ? eb.or([
            eb("reservations.userId", "=", userId),
            eb("contributions.userId", "is not", null),
          ])
        : eb("reservations.userId", "=", userId)
    )
    .orderBy("users.displayName")
    .orderBy("users.id")
    .orderBy(
      sql`case when wishes.deleted_at is not null or wishlists.deleted_at is not null then 2 when wishes.archived_at is not null then 1 else 0 end`
    )
    .orderBy(
      sql`coalesce(contributions.created_at, reservations.created_at)`,
      "desc"
    )
    .orderBy("wishes.id", "desc");

const makeReservationReadQueries = Effect.gen(
  function* makeReservationReadQueries() {
    const execute = yield* executor;

    const liveWish = SqlSchema.findOneOption({
      Request: ByUser,
      Result: Schema.Struct({
        addedById: Schema.NullOr(Schema.String),
        archived: Schema.Boolean,
        contributes: Schema.Boolean,
        friend: Schema.Boolean,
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
              eb
                .exists(
                  eb
                    .selectFrom("contributions")
                    .select("contributions.userId")
                    .whereRef("contributions.wishId", "=", "wishes.id")
                    .where("contributions.userId", "=", userId)
                )
                .as("contributes"),
              areFriends(userId, eb.ref("wishlists.ownerId")).as("friend"),
              "wishlists.ownerId",
              "reservations.userId as reserverId",
              secret,
              friendSees(userId)(eb).as("seen"),
            ])
            .where("wishes.id", "=", wishId)
            .where("wishes.deletedAt", "is", null)
            .where("wishlists.deletedAt", "is", null)
        ),
    });

    const reservationOf = SqlSchema.findOneOption({
      Request: ByUser,
      Result: Schema.Struct({ gone: Schema.Boolean }),
      execute: ({ userId, wishId }) =>
        execute(
          reservationsOnWishlists()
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

    const insert = SqlSchema.findOneOption({
      Request: Reserving,
      Result: MyReservation,
      execute: (values) =>
        execute(
          db
            .insertInto("reservations")
            .values(values)
            .onConflict((conflict) => conflict.column("wishId").doNothing())
            .returning(mine)
        ),
    });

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
            .returning(mine)
        ),
    });

    const remove = SqlSchema.findOneOption({
      Request: ByUser,
      Result: Schema.Struct({ wishId: Schema.String }),
      execute: (byUser) => execute(deleteOwn("reservations", byUser)),
    });

    return {
      insert: (values: typeof Reserving.Type) =>
        insert(values).pipe(Effect.orDie),
      remove: (byUser: typeof ByUser.Type) => remove(byUser).pipe(Effect.orDie),
      reserveNew: (byUser: typeof ByUser.Type) =>
        reserveNew(byUser).pipe(Effect.orDie),
      updateComment: (values: typeof Written.Type) =>
        updateComment(values).pipe(Effect.orDie),
    };
  }
);

const makeReservedQueries = Effect.gen(function* makeReservedQueries() {
  const execute = yield* executor;

  const reservedBy = SqlSchema.findAll({
    Request: Reader,
    Result: Schema.Struct({
      archiveReason: Schema.NullOr(ArchiveReason),
      comment: Schema.NullOr(Schema.String),
      contributed: Schema.Boolean,
      contributionAmount: Schema.NullOr(Schema.Int),
      currency: Schema.String,
      note: Schema.NullOr(Schema.String),
      ownerDisplayName: Schema.String,
      ownerHandle: Schema.String,
      ownerId: Schema.String,
      pictureHash: Schema.NullOr(Schema.String),
      price: Schema.NullOr(Schema.Finite),
      reserverDisplayName: Schema.String,
      reserverId: Schema.String,
      secret: Schema.Boolean,
      title: Schema.String,
      updatedSinceReserved: Schema.Boolean,
      url: Schema.NullOr(Schema.String),
      wishDeleted: Schema.Boolean,
      wishId: Schema.String,
      wishlistDeleted: Schema.Boolean,
      wishlistName: Schema.String,
    }),
    execute: (reader) => execute(reservedByQuery(reader)),
  });

  const exportedBy = SqlSchema.findAll({
    Request: Schema.String,
    Result: Schema.Struct({
      ...Struct.omit(ExportedReservation.fields, ["contributions"]),
      wishId: Schema.String,
    }),
    execute: (userId) =>
      execute(
        reservationsOnWishlists()
          .innerJoin("users", "users.id", "wishlists.ownerId")
          .select((eb) => [
            eb("wishes.archivedAt", "is not", null).as("archived"),
            "reservations.comment",
            "wishlists.currency",
            eb
              .or([
                eb("wishes.deletedAt", "is not", null),
                eb("wishlists.deletedAt", "is not", null),
              ])
              .as("deleted"),
            "reservations.openToSharing",
            "users.handle as ownerHandle",
            "reservations.purchasePrice",
            "reservations.createdAt as reservedAt",
            "wishes.id as wishId",
            "wishes.title as wishTitle",
          ])
          .where("reservations.userId", "=", userId)
          .orderBy("reservations.createdAt")
          .orderBy("wishes.id")
      ),
  });

  const exportedContributionsTo = SqlSchema.findAll({
    Request: Schema.String,
    Result: Schema.Struct({
      ...ExportedReceivedContribution.fields,
      wishId: Schema.String,
    }),
    execute: (userId) =>
      execute(
        db
          .selectFrom("contributions")
          .innerJoin(
            "reservations",
            "reservations.wishId",
            "contributions.wishId"
          )
          .innerJoin("users", "users.id", "contributions.userId")
          .select([
            "contributions.amount",
            "contributions.comment",
            "contributions.createdAt as contributedAt",
            "users.handle as contributorHandle",
            "contributions.wishId",
          ])
          .where("reservations.userId", "=", userId)
          .orderBy("contributions.createdAt")
          .orderBy("contributions.userId")
      ),
  });

  const exportedWithContributions = Effect.fn(
    function* exportedWithContributions(userId: string) {
      const reservations = yield* exportedBy(userId);
      const contributions = yield* exportedContributionsTo(userId);

      return reservations.map(({ wishId, ...reservation }) =>
        ExportedReservation.make({
          ...reservation,
          contributions: contributions.flatMap(
            ({ wishId: contributedTo, ...contribution }) =>
              contributedTo === wishId ? [contribution] : []
          ),
        })
      );
    }
  );

  return {
    exportedBy: (userId: string) =>
      exportedWithContributions(userId).pipe(Effect.orDie),
    reservedBy: (reader: typeof Reader.Type) =>
      reservedBy(reader).pipe(Effect.orDie),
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
