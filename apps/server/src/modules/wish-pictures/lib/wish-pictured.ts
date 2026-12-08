import { Schema } from "effect";

/** A fill found the Wish pictured already: it keeps that picture. */
export class WishPictured extends Schema.TaggedError<
  WishPictured,
  { readonly brand: unique symbol }
>()("WishPictured", {}) {}
