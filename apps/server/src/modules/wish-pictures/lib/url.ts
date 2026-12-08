import { Effect } from "effect";

import { FileStore, withPictureUrlOf } from "#/modules/files/index.ts";

/**
 * Scoped to its Wish, so deleting it never breaks another Wish's picture, and
 * named by its hash, so its URL changes with its bytes (ADR 0017).
 */
export const wishPictureKey = (wishId: string, pictureHash: string) =>
  `wish/${wishId}/${pictureHash}.webp`;

export const makeWishPictureUrl = Effect.gen(function* makeWishPictureUrl() {
  return withPictureUrlOf(yield* FileStore, wishPictureKey);
});
