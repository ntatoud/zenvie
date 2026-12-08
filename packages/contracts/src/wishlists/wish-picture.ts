import { Schema } from "effect";
import { HttpApiMiddleware, HttpApiSchema } from "effect/http-api";

import { tooLarge } from "#/profile-pictures/body-limit.ts";
import { PROFILE_PICTURE_TYPE } from "#/profile-pictures/profile-picture.ts";

/** The longest side a Wish picture may have, in pixels (ADR 0017). */
export const WISH_PICTURE_MAX_SIDE = 1200;

/** The most bytes a Wish picture may hold: 400 KB. */
export const WISH_PICTURE_MAX_BYTES = 409_600;

export const WISH_PICTURE_TYPE = PROFILE_PICTURE_TYPE;

export const WishPictureBytes = Schema.Uint8Array.pipe(
  HttpApiSchema.asUint8Array({ contentType: WISH_PICTURE_TYPE })
);

export const WishPictureUrl = Schema.Struct({ pictureUrl: Schema.String });

/**
 * Bounds a Wish picture's body before it is read: a `content-length` over
 * `WISH_PICTURE_MAX_BYTES` answers 413 `PictureTooLarge` unread, and a body
 * sent without one is read no further than that.
 */
export class WishPictureBodyLimit extends HttpApiMiddleware.Service<WishPictureBodyLimit>()(
  "@zenvie/contracts/wishlists/WishPictureBodyLimit",
  { error: tooLarge }
) {}
