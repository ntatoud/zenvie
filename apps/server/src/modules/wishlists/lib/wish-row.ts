import { Schema, Struct } from "effect";

import { OwnedWish } from "@zenvie/contracts/wishlists/wish";

/** A Wish's row: an `OwnedWish` with the hash its picture's URL is built from. */
export const WishRow = Schema.Struct({
  ...Struct.omit(OwnedWish.fields, ["pictureUrl"]),
  pictureHash: Schema.NullOr(Schema.String),
});
