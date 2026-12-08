import { Cause, Effect, Option, Schema } from "effect";
import { SqlSchema } from "effect/sql";
import { sql } from "kysely";

import { WishNotFound } from "@zenvie/contracts/wishlists/wish";
import {
  WISH_PICTURE_MAX_BYTES,
  WISH_PICTURE_MAX_SIDE,
} from "@zenvie/contracts/wishlists/wish-picture";
import { executor } from "@zenvie/effect-kysely/kysely";

import { db } from "#/modules/database/index.ts";
import { PictureCopier, PictureCopyFailed } from "#/modules/files/index.ts";
import { WishPictures } from "#/modules/wish-pictures/lib/service.ts";

const WishToCopy = Schema.Struct({
  addedById: Schema.NullOr(Schema.String),
  address: Schema.String,
  id: Schema.String,
  ownerId: Schema.String,
});

type Wish = typeof WishToCopy.Type;

// WARNING: `image_url` is raw SQL: the column is gone from `db.gen.ts` once its drop migrated, and this script runs before it does.
const imageAddress = sql<string>`btrim(wishes.image_url)`;

const wishesToCopy = Effect.gen(function* wishesToCopy() {
  const execute = yield* executor;

  return yield* SqlSchema.findAll({
    Request: Schema.Void,
    Result: WishToCopy,
    execute: () =>
      execute(
        db
          .selectFrom("wishes")
          .innerJoin("wishlists", "wishlists.id", "wishes.wishlistId")
          .select([
            "wishes.id",
            "wishes.addedById",
            "wishlists.ownerId",
            imageAddress.as("address"),
          ])
          .where(sql<boolean>`${imageAddress} <> ''`)
          .where("wishes.pictureHash", "is", null)
          .where("wishes.deletedAt", "is", null)
          .where("wishlists.deletedAt", "is", null)
          .orderBy("wishes.id")
      ),
  })(undefined).pipe(Effect.orDie);
});

const COPIES_AT_ONCE = 4;

const holderOf = ({ addedById, id, ownerId }: Wish) => ({
  secret: addedById !== null,
  userId: addedById ?? ownerId,
  wishId: id,
});

const reasonOf = (cause: Cause.Cause<{ readonly _tag: string }>) =>
  Option.match(Cause.findErrorOption(cause), {
    onNone: () => String(Cause.squash(cause)),
    onSome: (error) =>
      error instanceof PictureCopyFailed ? error.reason : error._tag,
  });

/**
 * Copies each live, unpictured Wish's image address into its Wish picture, as
 * a pasted one, and answers the Wishes copied and those failed, with why,
 * defects included. A Wish pictured since is skipped, a rerun included.
 * `dryRun` checks and fetches but stores nothing.
 */
export const copyImageUrls = Effect.fn("copyImageUrls")(
  function* copyImageUrls({ dryRun }: { readonly dryRun: boolean }) {
    const copier = yield* PictureCopier;
    const pictures = yield* WishPictures;

    const copyOne = (wish: Wish) =>
      pictures.holds(holderOf(wish)).pipe(
        Effect.filterOrFail(
          (held) => held,
          () => WishNotFound.make({})
        ),
        Effect.andThen(
          copier.copyOrWhy(wish.address, {
            maxBytes: WISH_PICTURE_MAX_BYTES,
            maxSide: WISH_PICTURE_MAX_SIDE,
          })
        ),
        Effect.flatMap((bytes) =>
          dryRun ? Effect.void : pictures.fill(holderOf(wish), bytes)
        ),
        Effect.matchCause({
          onFailure: (cause) => ({
            _tag: "Failed" as const,
            address: wish.address,
            reason: reasonOf(cause),
            wishId: wish.id,
          }),
          onSuccess: () => ({ _tag: "Copied" as const, wishId: wish.id }),
        })
      );

    const outcomes = yield* Effect.forEach(yield* wishesToCopy, copyOne, {
      concurrency: COPIES_AT_ONCE,
    });

    return {
      copied: outcomes.flatMap((outcome) =>
        outcome._tag === "Copied" ? [outcome.wishId] : []
      ),
      failed: outcomes.flatMap((outcome) =>
        outcome._tag === "Failed"
          ? [
              {
                address: outcome.address,
                reason: outcome.reason,
                wishId: outcome.wishId,
              },
            ]
          : []
      ),
    };
  }
);
