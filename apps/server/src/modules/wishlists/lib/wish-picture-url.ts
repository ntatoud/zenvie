import { Effect, Schema, Struct } from "effect";

import { OwnedWish } from "@zenvie/contracts/wishlists/wish";

import { FileStore, withPictureUrlOf } from "#/modules/files/index.ts";

/**
 * Scoped to its Wish, so deleting it never breaks another Wish's picture, and
 * named by its hash, so its URL changes with its bytes (ADR 0017).
 */
export const wishPictureKey = (wishId: string, pictureHash: string) =>
  `wish/${wishId}/${pictureHash}.webp`;

/** A Wish's row: an `OwnedWish` with the hash its picture's URL is built from. */
export const WishRow = Schema.Struct({
  ...Struct.omit(OwnedWish.fields, ["pictureUrl"]),
  pictureHash: Schema.NullOr(Schema.String),
});

export const makeWishPictureUrl = Effect.gen(function* makeWishPictureUrl() {
  return withPictureUrlOf(yield* FileStore, wishPictureKey);
});
