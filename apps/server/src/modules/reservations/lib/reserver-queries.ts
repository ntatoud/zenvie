import { Effect, Schema } from "effect";
import { SqlSchema } from "effect/sql";

import { executor } from "@zenvie/effect-kysely/kysely";

import { db } from "#/modules/database/index.ts";

/** The content a reserver is told about when it changes, and who to tell. */
const ReservedWish = Schema.Struct({
  note: Schema.NullOr(Schema.String),
  ownerName: Schema.String,
  price: Schema.NullOr(Schema.Finite),
  reserverId: Schema.String,
  title: Schema.String,
  url: Schema.NullOr(Schema.String),
});

const WishlistReserver = Schema.Struct({
  ownerName: Schema.String,
  reserverId: Schema.String,
  wishlistName: Schema.String,
});

/**
 * The queries that find who holds a Reservation on a Wish, a Wishlist or any
 * Wish of an Owner. A SqlError, or a row that does not decode, is a defect.
 */
export const makeReserverQueries = Effect.gen(function* makeReserverQueries() {
  const execute = yield* executor;

  // The Wish `wishId` and the User who reserved it, deleted or not.
  const reservedWish = SqlSchema.findOneOption({
    Request: Schema.String,
    Result: ReservedWish,
    execute: (wishId) =>
      execute(
        db
          .selectFrom("reservations")
          .innerJoin("wishes", "wishes.id", "reservations.wishId")
          .innerJoin("wishlists", "wishlists.id", "wishes.wishlistId")
          .innerJoin("users", "users.id", "wishlists.ownerId")
          .select([
            "wishes.note",
            "users.displayName as ownerName",
            "wishes.price",
            "reservations.userId as reserverId",
            "wishes.title",
            "wishes.url",
          ])
          .where("reservations.wishId", "=", wishId)
      ),
  });

  // Each User with a Reservation on a Wish of the Wishlist not deleted
  // before it, once: one whose Wish was deleted was told then.
  const reserversOfWishlist = SqlSchema.findAll({
    Request: Schema.String,
    Result: WishlistReserver,
    execute: (wishlistId) =>
      execute(
        db
          .selectFrom("reservations")
          .innerJoin("wishes", "wishes.id", "reservations.wishId")
          .innerJoin("wishlists", "wishlists.id", "wishes.wishlistId")
          .innerJoin("users", "users.id", "wishlists.ownerId")
          .select([
            "users.displayName as ownerName",
            "reservations.userId as reserverId",
            "wishlists.name as wishlistName",
          ])
          .distinct()
          .where("wishlists.id", "=", wishlistId)
          .where("wishes.deletedAt", "is", null)
      ),
  });

  const reserverOf = SqlSchema.findOneOption({
    Request: Schema.String,
    Result: Schema.Struct({ userId: Schema.String }),
    execute: (wishId) =>
      execute(
        db
          .selectFrom("reservations")
          .select("userId")
          .where("wishId", "=", wishId)
      ),
  });

  // Each User holding a Reservation on a Wish of `ownerId`'s Wishlists, once.
  const reserversOfOwner = SqlSchema.findAll({
    Request: Schema.String,
    Result: Schema.Struct({ userId: Schema.String }),
    execute: (ownerId) =>
      execute(
        db
          .selectFrom("reservations")
          .innerJoin("wishes", "wishes.id", "reservations.wishId")
          .innerJoin("wishlists", "wishlists.id", "wishes.wishlistId")
          .select("reservations.userId")
          .distinct()
          .where("wishlists.ownerId", "=", ownerId)
      ),
  });

  return {
    reservedWish: (wishId: string) => reservedWish(wishId).pipe(Effect.orDie),
    /** Who holds the Reservation of the Wish `wishId`, if anyone. */
    reserverOf: (wishId: string) => reserverOf(wishId).pipe(Effect.orDie),
    reserversOfOwner: (ownerId: string) =>
      reserversOfOwner(ownerId).pipe(
        Effect.map((rows) => rows.map(({ userId }) => userId)),
        Effect.orDie
      ),
    reserversOfWishlist: (wishlistId: string) =>
      reserversOfWishlist(wishlistId).pipe(Effect.orDie),
  };
});
