import { Array as Arr, Context, Effect, Layer, Option } from "effect";
import { SqlClient } from "effect/sql";

import { WishNotFound } from "@zenvie/contracts/wishlists/wish";
import {
  PictureNotCopied,
  WISH_PICTURE_MAX_BYTES,
  WISH_PICTURE_MAX_SIDE,
  WISH_PICTURE_TYPE,
} from "@zenvie/contracts/wishlists/wish-picture";

import { inTransaction } from "#/modules/database/index.ts";
import {
  checkWebp,
  FileStore,
  PictureCopier,
  pictureHashOf,
} from "#/modules/files/index.ts";
import type {
  Holder as HolderSchema,
  Picture as PictureSchema,
} from "#/modules/wish-pictures/lib/queries.ts";
import { makeWishPictureQueries } from "#/modules/wish-pictures/lib/queries.ts";
import { wishPictureKey } from "#/modules/wish-pictures/lib/url.ts";
import { WishPictured } from "#/modules/wish-pictures/lib/wish-pictured.ts";

const check = (bytes: Uint8Array) =>
  checkWebp(
    bytes,
    WISH_PICTURE_MAX_BYTES,
    ({ height, width }) =>
      width <= WISH_PICTURE_MAX_SIDE && height <= WISH_PICTURE_MAX_SIDE
  );

type Holder = typeof HolderSchema.Type;

type Picture = typeof PictureSchema.Type;

const anyHeld = () => Effect.void;

const unpictured = (held: Option.Option<string>) =>
  Option.isSome(held) ? Effect.fail(new WishPictured()) : Effect.void;

const notCopied = () => Effect.fail(PictureNotCopied.make({}));

const makeWishPictures = Effect.gen(function* makeWishPictures() {
  const files = yield* FileStore;
  const copier = yield* PictureCopier;
  const queries = yield* makeWishPictureQueries;
  const sql = yield* SqlClient.SqlClient;

  const removeObject = (wishId: string, pictureHash: string) =>
    files.remove(wishPictureKey(wishId, pictureHash)).pipe(
      Effect.ignore({
        log: "Warn",
        message: "Wish picture not deleted",
      })
    );

  // WARNING: the delete holds the Wish's row and checks the hash again, so a set of the same picture under way never loses its object.
  const deleteDropped = (wishId: string, dropped: Option.Option<string>) =>
    Option.isNone(dropped)
      ? Effect.void
      : Effect.gen(function* deleteIfStillDropped() {
          const current = yield* queries.lockedHash(wishId);

          if (Option.contains(current, dropped.value)) {
            return;
          }

          yield* removeObject(wishId, dropped.value);
        }).pipe(inTransaction(sql));

  const clear = (pictures: readonly Picture[]) =>
    Arr.isReadonlyArrayNonEmpty(pictures)
      ? queries.clearHashes(pictures).pipe(Effect.as(pictures))
      : Effect.succeed(pictures);

  const deleteAfter =
    (wishId: string) =>
    <E, R>(dropping: Effect.Effect<Option.Option<string>, E, R>) =>
      dropping.pipe(
        Effect.flatMap((dropped) => deleteDropped(wishId, dropped))
      );

  const swap = <E>(
    holder: Holder,
    next: { readonly bytes: Uint8Array; readonly pictureHash: string } | null,
    guard: (held: Option.Option<string>) => Effect.Effect<void, E>
  ) =>
    Effect.gen(function* lockedSwap() {
      const held = yield* queries.heldBy(holder);

      if (Option.isNone(held)) {
        return yield* Effect.fail(WishNotFound.make({}));
      }

      yield* guard(held.value);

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
    }).pipe(inTransaction(sql), deleteAfter(holder.wishId));

  const checkedSwap = Effect.fnUntraced(function* checkedSwap<E>(
    holder: Holder,
    bytes: Uint8Array,
    guard: (held: Option.Option<string>) => Effect.Effect<void, E>
  ) {
    yield* check(bytes);

    const pictureHash = pictureHashOf(bytes);

    yield* swap(holder, { bytes, pictureHash }, guard);

    return pictureHash;
  });

  const set = Effect.fn("WishPictures.set")(function* set(
    holder: Holder,
    bytes: Uint8Array
  ) {
    const pictureHash = yield* checkedSwap(holder, bytes, anyHeld);

    return {
      pictureUrl: files.urlOf(wishPictureKey(holder.wishId, pictureHash)),
    };
  });

  const copy = Effect.fn("WishPictures.copy")(function* copy(
    holder: Holder,
    address: string
  ) {
    if (Option.isNone(yield* queries.heldBy(holder))) {
      return yield* Effect.fail(WishNotFound.make({}));
    }

    const bytes = yield* copier.copy(address, {
      maxBytes: WISH_PICTURE_MAX_BYTES,
      maxSide: WISH_PICTURE_MAX_SIDE,
    });

    return yield* set(holder, bytes).pipe(
      Effect.catchTags({
        PictureNotWebp: notCopied,
        PictureTooLarge: notCopied,
        PictureWrongSize: notCopied,
      })
    );
  });

  return {
    copy,
    deleteAfter,
    deleteAll: (pictures: readonly Picture[]) =>
      Effect.forEach(
        pictures,
        ({ id, pictureHash }) => deleteDropped(id, Option.some(pictureHash)),
        { discard: true }
      ),
    drop: (wishId: string) =>
      queries
        .lockedHash(wishId)
        .pipe(Effect.tap(() => queries.setHash(wishId, null))),
    dropAmong: (wishIds: readonly string[]) =>
      Arr.isReadonlyArrayNonEmpty(wishIds)
        ? queries.lockPicturesAmong(wishIds).pipe(Effect.flatMap(clear))
        : Effect.succeed([]),
    dropOfUser: (userId: string) =>
      queries.lockPicturesOfUser(userId).pipe(Effect.flatMap(clear)),
    dropOfWishlist: (wishlistId: string) =>
      queries.lockPicturesOfWishlist(wishlistId).pipe(Effect.flatMap(clear)),
    fill: (holder: Holder, bytes: Uint8Array) =>
      checkedSwap(holder, bytes, unpictured).pipe(
        Effect.asVoid,
        Effect.withSpan("WishPictures.fill")
      ),
    holds: (holder: Holder) =>
      queries.heldBy(holder).pipe(Effect.map(Option.isSome)),
    remove: (holder: Holder) =>
      swap(holder, null, anyHeld).pipe(Effect.withSpan("WishPictures.remove")),
    set,
  };
});

/**
 * Wish pictures (ADR 0017). A set checks the WebP again, then stores it and
 * swaps the hash on the Wish holding its row; a copy sets one made from an
 * address; a fill sets one only on a Wish that has none. The object a change, a removal or the Wish's delete drops (its
 * Wishlist's, its User's, a Friendship's end included) goes once it commits.
 */
export class WishPictures extends Context.Service<WishPictures>()(
  "@zenvie/server/wish-pictures/WishPictures",
  {
    make: makeWishPictures,
  }
) {
  static readonly layer = Layer.effect(WishPictures, makeWishPictures);
}
