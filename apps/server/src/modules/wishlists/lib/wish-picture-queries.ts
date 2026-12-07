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

    const ofUser = SqlSchema.findAll({
      Request: Schema.String,
      Result: Schema.Struct({ id: Schema.String, pictureHash: Schema.String }),
      execute: (userId) =>
        execute(
          db
            .selectFrom("wishes")
            .innerJoin("wishlists", "wishlists.id", "wishes.wishlistId")
            .select(["wishes.id", "wishes.pictureHash"])
            .where("wishes.pictureHash", "is not", null)
            .where((eb) =>
              eb.or([
                eb("wishlists.ownerId", "=", userId),
                eb("wishes.addedById", "=", userId),
              ])
            )
        ),
    });

    return {
      heldBy: (holder: typeof Holder.Type) =>
        heldBy(holder).pipe(Effect.map(Option.map(hashOf)), Effect.orDie),
      lockedHash: (wishId: string) =>
        lockedHash(wishId).pipe(
          Effect.map(Option.flatMap(hashOf)),
          Effect.orDie
        ),
      ofUser: (userId: string) => ofUser(userId).pipe(Effect.orDie),
      setHash: (wishId: string, pictureHash: string | null) =>
        setHash({ pictureHash, wishId }).pipe(Effect.orDie),
    };
  }
);
