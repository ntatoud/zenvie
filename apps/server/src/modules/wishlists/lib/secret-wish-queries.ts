import { Effect, Schema } from "effect";
import { SqlSchema } from "effect/sql";

import { executor } from "@zenvie/effect-kysely/kysely";

import { seenBy } from "#/modules/audiences/index.ts";
import { db } from "#/modules/database/index.ts";
import {
  makeReservationQueries,
  makeReserverQueries,
} from "#/modules/reservations/index.ts";
import {
  SecretWishRow,
  secretWishesWithReservation,
} from "#/modules/wishlists/lib/friend-wishlist-queries.ts";
import {
  Content,
  contentChange,
} from "#/modules/wishlists/lib/wish-queries.ts";

/** The Secret Wish `wishId`, as its creator `userId` acts on it. */
const ByCreator = Schema.Struct({
  userId: Schema.String,
  wishId: Schema.String,
});

/** An update of the live Secret Wish `wishId` added by `userId`, or of no row. */
const liveAddedBy = ({ userId, wishId }: typeof ByCreator.Type) =>
  db
    .updateTable("wishes")
    .where("id", "=", wishId)
    .where("addedById", "=", userId)
    .where("deletedAt", "is", null);

const makeSecretWishReadQueries = Effect.gen(
  function* makeSecretWishReadQueries() {
    const execute = yield* executor;

    // The live Secret Wish `wishId` its creator `userId` added, on a live
    // Wishlist: its Owner, and whether the Wishlist's Audience holds them.
    // `locked` takes the row `for update`: a Reservation's insert, which
    // holds a key share of it, waits for the transaction, or it for that.
    const addedBy = SqlSchema.findOneOption({
      Request: Schema.Struct({ ...ByCreator.fields, locked: Schema.Boolean }),
      Result: Schema.Struct({ ownerId: Schema.String, seen: Schema.Boolean }),
      execute: ({ locked, userId, wishId }) => {
        const query = db
          .selectFrom("wishes")
          .innerJoin("wishlists", "wishlists.id", "wishes.wishlistId")
          .select((eb) => ["wishlists.ownerId", seenBy(userId)(eb).as("seen")])
          .where("wishes.id", "=", wishId)
          .where("wishes.addedById", "=", userId)
          .where("wishes.deletedAt", "is", null)
          .where("wishlists.deletedAt", "is", null);

        return execute(locked ? query.forUpdate("wishes") : query);
      },
    });

    const secretWish = SqlSchema.findOne({
      Request: Schema.String,
      Result: SecretWishRow,
      execute: (wishId) =>
        execute(secretWishesWithReservation().where("wishes.id", "=", wishId)),
    });

    return {
      addedBy: (byCreator: typeof ByCreator.Type, locked: boolean) =>
        addedBy({ ...byCreator, locked }).pipe(Effect.orDie),
      reserverOf: (yield* makeReserverQueries).reserverOf,
      secretWish: (wishId: string) => secretWish(wishId).pipe(Effect.orDie),
    };
  }
);

/** The queries that write a Secret Wish, and its creator's Reservation. */
const makeSecretWishWriteQueries = Effect.gen(
  function* makeSecretWishWriteQueries() {
    const execute = yield* executor;
    const reservations = yield* makeReservationQueries;

    const insert = SqlSchema.findOne({
      Request: Schema.Struct({
        ...Content.fields,
        addedById: Schema.String,
        wishlistId: Schema.String,
      }),
      Result: Schema.Struct({ id: Schema.String }),
      execute: (values) =>
        execute(db.insertInto("wishes").values(values).returning("id")),
    });

    const update = SqlSchema.findOneOption({
      Request: Schema.Struct({ ...ByCreator.fields, content: Content }),
      Result: Schema.Struct({ id: Schema.String }),
      execute: ({ content, ...byCreator }) =>
        execute(
          liveAddedBy(byCreator).set(contentChange(content)).returning("id")
        ),
    });

    const softDelete = SqlSchema.void({
      Request: ByCreator,
      execute: (byCreator) =>
        execute(
          liveAddedBy(byCreator).set({
            deletedAt: new Date(),
            updatedAt: new Date(),
          })
        ),
    });

    return {
      insert: (
        values: typeof Content.Type,
        wishlistId: string,
        userId: string
      ) =>
        insert({ ...values, addedById: userId, wishlistId }).pipe(
          Effect.map(({ id }) => id),
          Effect.orDie
        ),
      reserve: reservations.reserveNew,
      // Its creator's own Reservation goes first: no trace of what they
      // deleted themselves.
      softDelete: (byCreator: typeof ByCreator.Type) =>
        reservations
          .remove(byCreator)
          .pipe(Effect.andThen(softDelete(byCreator)), Effect.orDie),
      update: (
        byCreator: typeof ByCreator.Type,
        content: typeof Content.Type
      ) => update({ ...byCreator, content }).pipe(Effect.orDie),
    };
  }
);

/**
 * The queries of Secret Wishes, as Friends of the Owner act on them; none of
 * them is ever run for the Owner. A SqlError, or a row that does not decode,
 * is a defect.
 */
export const makeSecretWishQueries = Effect.gen(
  function* makeSecretWishQueries() {
    return {
      ...(yield* makeSecretWishReadQueries),
      ...(yield* makeSecretWishWriteQueries),
    };
  }
);
