import { Effect, Option, Schema } from "effect";
import { SqlSchema } from "effect/sql";

import { executor } from "@zenvie/effect-kysely/kysely";

import { friendSees } from "#/modules/audiences/index.ts";
import { db } from "#/modules/database/index.ts";

/** Who asks for a Wish picture: the Owner, or the Friend who added a Secret Wish. */
export const Holder = Schema.Struct({
  secret: Schema.Boolean,
  userId: Schema.String,
  wishId: Schema.String,
});

const PictureHashRow = Schema.Struct({
  pictureHash: Schema.NullOr(Schema.String),
});

/** A Wish's picture: the key's parts of its object. */
export const Picture = Schema.Struct({
  id: Schema.String,
  pictureHash: Schema.String,
});

const hashOf = ({ pictureHash }: typeof PictureHashRow.Type) =>
  Option.fromNullOr(pictureHash);

const liveWish = (wishId: string) =>
  db
    .selectFrom("wishes")
    .innerJoin("wishlists", "wishlists.id", "wishes.wishlistId")
    .select("wishes.pictureHash")
    .where("wishes.id", "=", wishId)
    .where("wishes.deletedAt", "is", null)
    .where("wishlists.deletedAt", "is", null);

/**
 * The queries of Wish pictures. Each read takes the Wish's row `for update`,
 * so a change and the delete of the object it drops run one after the other.
 * A SqlError is a defect.
 */
export const makeWishPictureQueries = Effect.gen(
  function* makeWishPictureQueries() {
    const execute = yield* executor;

    const heldBy = SqlSchema.findOneOption({
      Request: Holder,
      Result: PictureHashRow,
      execute: ({ secret, userId, wishId }) =>
        execute(
          (secret
            ? liveWish(wishId)
                .where("wishes.addedById", "=", userId)
                .where(friendSees(userId))
            : liveWish(wishId)
                .where("wishes.addedById", "is", null)
                .where("wishlists.ownerId", "=", userId)
          ).forUpdate("wishes")
        ),
    });

    // WARNING: a change locks its Wishlist before its Wish, the order a delete of the Wishlist or its Owner takes, so it never lands on a Wish they delete.
    const shareWishlistOf = SqlSchema.findAll({
      Request: Schema.String,
      Result: Schema.Struct({ id: Schema.String }),
      execute: (wishId) =>
        execute(
          db
            .selectFrom("wishlists")
            .select("id")
            .where("id", "=", (eb) =>
              eb
                .selectFrom("wishes")
                .select("wishlistId")
                .where("wishes.id", "=", wishId)
            )
            .forShare()
        ),
    });

    const lockWishlistsOf = SqlSchema.findAll({
      Request: Schema.String,
      Result: Schema.Struct({ id: Schema.String }),
      execute: (ownerId) =>
        execute(
          db
            .selectFrom("wishlists")
            .select("id")
            .where("ownerId", "=", ownerId)
            .orderBy("id")
            .forUpdate()
        ),
    });

    const lockedHash = SqlSchema.findOneOption({
      Request: Schema.String,
      Result: PictureHashRow,
      execute: (wishId) =>
        execute(
          db
            .selectFrom("wishes")
            .select("pictureHash")
            .where("id", "=", wishId)
            .forUpdate()
        ),
    });

    const setHash = SqlSchema.void({
      Request: Schema.Struct({
        pictureHash: Schema.NullOr(Schema.String),
        wishId: Schema.String,
      }),
      execute: ({ pictureHash, wishId }) =>
        execute(
          db.updateTable("wishes").set({ pictureHash }).where("id", "=", wishId)
        ),
    });

    // WARNING: in id order, as a Friendship's end locks its Secret Wishes, so the two never deadlock.
    const pictured = db
      .selectFrom("wishes")
      .innerJoin("wishlists", "wishlists.id", "wishes.wishlistId")
      .select(["wishes.id", "wishes.pictureHash"])
      .where("wishes.pictureHash", "is not", null)
      .orderBy("wishes.id")
      .forUpdate("wishes");

    const picturedOfUser = SqlSchema.findAll({
      Request: Schema.String,
      Result: Picture,
      execute: (userId) =>
        execute(
          pictured.where((eb) =>
            eb.or([
              eb("wishlists.ownerId", "=", userId),
              eb("wishes.addedById", "=", userId),
            ])
          )
        ),
    });

    const picturedOfWishlist = SqlSchema.findAll({
      Request: Schema.String,
      Result: Picture,
      execute: (wishlistId) =>
        execute(pictured.where("wishes.wishlistId", "=", wishlistId)),
    });

    const picturedAmong = SqlSchema.findAll({
      Request: Schema.NonEmptyArray(Schema.String),
      Result: Picture,
      execute: (wishIds) => execute(pictured.where("wishes.id", "in", wishIds)),
    });

    const clearHashes = SqlSchema.void({
      Request: Schema.NonEmptyArray(Picture),
      execute: (pictures) =>
        execute(
          db
            .updateTable("wishes")
            .set({ pictureHash: null })
            .where(
              "id",
              "in",
              pictures.map(({ id }) => id)
            )
        ),
    });

    return {
      clearHashes: (
        pictures: readonly [typeof Picture.Type, ...(typeof Picture.Type)[]]
      ) => clearHashes(pictures).pipe(Effect.orDie),
      heldBy: (holder: typeof Holder.Type) =>
        shareWishlistOf(holder.wishId).pipe(
          Effect.andThen(heldBy(holder)),
          Effect.map(Option.map(hashOf)),
          Effect.orDie
        ),
      lockedHash: (wishId: string) =>
        lockedHash(wishId).pipe(
          Effect.map(Option.flatMap(hashOf)),
          Effect.orDie
        ),
      picturedAmong: (wishIds: readonly [string, ...string[]]) =>
        picturedAmong(wishIds).pipe(Effect.orDie),
      picturedOfUser: (userId: string) =>
        lockWishlistsOf(userId).pipe(
          Effect.andThen(picturedOfUser(userId)),
          Effect.orDie
        ),
      picturedOfWishlist: (wishlistId: string) =>
        picturedOfWishlist(wishlistId).pipe(Effect.orDie),
      setHash: (wishId: string, pictureHash: string | null) =>
        setHash({ pictureHash, wishId }).pipe(Effect.orDie),
    };
  }
);
