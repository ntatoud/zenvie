import { Schema } from "effect";

/** Why a picture's address gave no Wish picture, for the logs. */
export class PictureCopyFailed extends Schema.TaggedError<
  PictureCopyFailed,
  { readonly brand: unique symbol }
>()("PictureCopyFailed", { reason: Schema.String }) {}
