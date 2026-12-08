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

const LockedWish = Schema.Struct({
  id: Schema.String,
  pictureHash: Schema.NullOr(Schema.String),
});

const picturedOnly = (wishes: readonly (typeof LockedWish.Type)[]) =>
  wishes.flatMap(({ id, pictureHash }) =>
    pictureHash === null ? [] : [{ id, pictureHash }]
  );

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

    // WARNING: Friendships before Wishlists and Wishes, the order a Friendship's end and an Audience's change take.
    const lockFriendshipsOf = SqlSchema.findAll({
      Request: Schema.String,
      Result: Schema.Struct({ firstUserId: Schema.String }),
      execute: (userId) =>
        execute(
          db
            .selectFrom("friendships")
            .select("firstUserId")
            .where((eb) =>
              eb.or([
                eb("firstUserId", "=", userId),
                eb("secondUserId", "=", userId),
              ])
            )
            .orderBy("firstUserId")
            .orderBy("secondUserId")
            .forUpdate()
        ),
    });

    // WARNING: the Audience rows before their Wishlists (ADR 0010): those of the User's Wishlists, and those naming the User.
    const lockAudienceRowsOf = (userId: string) => {
      const own = db
        .selectFrom("wishlists")
        .select("id")
        .where("ownerId", "=", userId);

      return execute(
        db
          .selectFrom("wishlistAudienceCircles")
          .select("wishlistId")
          .where("wishlistId", "in", own)
          .orderBy("wishlistId")
          .orderBy("circleId")
          .forUpdate()
      ).pipe(
        Effect.andThen(
          execute(
            db
              .selectFrom("wishlistAudienceFriends")
              .select("wishlistId")
              .where((eb) =>
                eb.or([
                  eb("wishlistId", "in", own),
                  eb("friendId", "=", userId),
                ])
              )
              .orderBy("wishlistId")
              .orderBy("friendId")
              .forUpdate()
          )
        )
      );
    };

    // WARNING: their own, and those whose Audience names them, which a trigger narrows at commit, after the Wishes.
    const lockWishlistsOf = SqlSchema.findAll({
      Request: Schema.String,
      Result: Schema.Struct({ id: Schema.String }),
      execute: (userId) =>
        execute(
          db
            .selectFrom("wishlists")
            .select("id")
            .where((eb) =>
              eb.or([
                eb("ownerId", "=", userId),
                eb(
                  "id",
                  "in",
                  eb
                    .selectFrom("wishlistAudienceFriends")
                    .select("wishlistId")
                    .where("friendId", "=", userId)
                ),
              ])
            )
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

    // WARNING: every Wish, pictured or not, in id order: a set waiting on one lands before the read, and a Friendship's end locks in the same order.
    const lockWishes = db
      .selectFrom("wishes")
      .innerJoin("wishlists", "wishlists.id", "wishes.wishlistId")
      .select(["wishes.id", "wishes.pictureHash"])
      .orderBy("wishes.id")
      .forUpdate("wishes");

    const lockWishesOfUser = SqlSchema.findAll({
      Request: Schema.String,
      Result: LockedWish,
      execute: (userId) =>
        execute(
          lockWishes.where((eb) =>
            eb.or([
              eb("wishlists.ownerId", "=", userId),
              eb("wishes.addedById", "=", userId),
            ])
          )
        ),
    });

    const lockWishesOfWishlist = SqlSchema.findAll({
      Request: Schema.String,
      Result: LockedWish,
      execute: (wishlistId) =>
        execute(lockWishes.where("wishes.wishlistId", "=", wishlistId)),
    });

    const lockWishesAmong = SqlSchema.findAll({
      Request: Schema.NonEmptyArray(Schema.String),
      Result: LockedWish,
      execute: (wishIds) =>
        execute(lockWishes.where("wishes.id", "in", wishIds)),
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
      lockPicturesAmong: (wishIds: readonly [string, ...string[]]) =>
        lockWishesAmong(wishIds).pipe(Effect.map(picturedOnly), Effect.orDie),
      lockPicturesOfUser: (userId: string) =>
        lockFriendshipsOf(userId).pipe(
          Effect.andThen(lockAudienceRowsOf(userId)),
          Effect.andThen(lockWishlistsOf(userId)),
          Effect.andThen(lockWishesOfUser(userId)),
          Effect.map(picturedOnly),
          Effect.orDie
        ),
      lockPicturesOfWishlist: (wishlistId: string) =>
        lockWishesOfWishlist(wishlistId).pipe(
          Effect.map(picturedOnly),
          Effect.orDie
        ),
      lockedHash: (wishId: string) =>
        lockedHash(wishId).pipe(
          Effect.map(Option.flatMap(hashOf)),
          Effect.orDie
        ),
      setHash: (wishId: string, pictureHash: string | null) =>
        setHash({ pictureHash, wishId }).pipe(Effect.orDie),
    };
  }
);
