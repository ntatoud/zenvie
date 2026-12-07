import { Context, Effect, Layer, Option } from "effect";
import { SqlClient } from "effect/sql";

import {
  PictureNotWebp,
  PictureTooLarge,
  PictureWrongSize,
} from "@zenvie/contracts/profile-pictures/profile-picture";
import { WishNotFound } from "@zenvie/contracts/wishlists/wish";
import {
  WISH_PICTURE_MAX_BYTES,
  WISH_PICTURE_MAX_SIDE,
  WISH_PICTURE_TYPE,
} from "@zenvie/contracts/wishlists/wish-picture";

import { inTransaction } from "#/modules/database/index.ts";
import { FileStore, pictureHashOf, webpSize } from "#/modules/files/index.ts";
import { makeWishPictureQueries } from "#/modules/wishlists/lib/wish-picture-queries.ts";
import { wishPictureKey } from "#/modules/wishlists/lib/wish-picture-url.ts";

const check = (bytes: Uint8Array) => {
  if (bytes.length > WISH_PICTURE_MAX_BYTES) {
    return Effect.fail(PictureTooLarge.make({}));
  }

  const size = webpSize(bytes);

  if (Option.isNone(size)) {
    return Effect.fail(PictureNotWebp.make({}));
  }

  return size.value.width <= WISH_PICTURE_MAX_SIDE &&
    size.value.height <= WISH_PICTURE_MAX_SIDE
    ? Effect.void
    : Effect.fail(PictureWrongSize.make({}));
};

interface Holder {
  readonly secret: boolean;
  readonly userId: string;
  readonly wishId: string;
}

const makeWishPictures = Effect.gen(function* makeWishPictures() {
  const files = yield* FileStore;
  const queries = yield* makeWishPictureQueries;
  const sql = yield* SqlClient.SqlClient;

  // WARNING: the delete holds the Wish's row and checks the hash again, so a set of the same picture under way never loses its object.
  const deleteDropped = (wishId: string, dropped: Option.Option<string>) =>
    Option.isNone(dropped)
      ? Effect.void
      : Effect.gen(function* deleteIfStillDropped() {
          const current = yield* queries.lockedHash(wishId);

          if (Option.contains(current, dropped.value)) {
            return;
          }

          yield* files.remove(wishPictureKey(wishId, dropped.value)).pipe(
            Effect.ignore({
              log: "Warn",
              message: "Wish picture not deleted",
            })
          );
        }).pipe(inTransaction(sql));

  const swap = (
    holder: Holder,
    next: { readonly bytes: Uint8Array; readonly pictureHash: string } | null
  ) =>
    Effect.gen(function* lockedSwap() {
      const held = yield* queries.heldBy(holder);

      if (Option.isNone(held)) {
        return yield* Effect.fail(WishNotFound.make({}));
      }

      if (next !== null) {
        yield* files
          .put(wishPictureKey(holder.wishId, next.pictureHash), {
            bytes: next.bytes,
            contentType: WISH_PICTURE_TYPE,
          })
          .pipe(Effect.orDie);
      }

      yield* queries.setHash(holder.wishId, next?.pictureHash ?? null);

      return held.value;
    }).pipe(
      inTransaction(sql),
      Effect.flatMap((previous) => deleteDropped(holder.wishId, previous))
    );

  const set = Effect.fn("WishPictures.set")(function* set(
    holder: Holder,
    bytes: Uint8Array
  ) {
    yield* check(bytes);

    const pictureHash = pictureHashOf(bytes);

    yield* swap(holder, { bytes, pictureHash });

    return {
      pictureUrl: files.urlOf(wishPictureKey(holder.wishId, pictureHash)),
    };
  });

  return {
    deleteDropped,
    deleteWithUser: <A, E, R>(
      userId: string,
      deleteUser: Effect.Effect<A, E, R>
    ) =>
      Effect.gen(function* deleteWithUser() {
        const pictures = yield* queries.ofUser(userId);
        const deleted = yield* deleteUser;

        for (const { id, pictureHash } of pictures) {
          yield* files.remove(wishPictureKey(id, pictureHash)).pipe(
            Effect.ignore({
              log: "Warn",
              message: "Wish picture not deleted",
            })
          );
        }

        return deleted;
      }),
    drop: (wishId: string) =>
      queries
        .lockedHash(wishId)
        .pipe(Effect.tap(() => queries.setHash(wishId, null))),
    remove: (holder: Holder) =>
      swap(holder, null).pipe(Effect.withSpan("WishPictures.remove")),
    set,
  };
});

/**
 * Wish pictures (ADR 0017). A set checks the WebP again, then stores it and
 * swaps the hash on the Wish holding its row; the object a change, a removal
 * or the Wish's delete drops is deleted once it commits.
 */
export class WishPictures extends Context.Service<WishPictures>()(
  "@zenvie/server/wishlists/WishPictures",
  {
    make: makeWishPictures,
  }
) {
  static readonly layer = Layer.effect(WishPictures, makeWishPictures);
}
