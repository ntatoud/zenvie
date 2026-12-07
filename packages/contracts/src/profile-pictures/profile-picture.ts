import { Schema } from "effect";
import { HttpApiSchema } from "effect/http-api";

export const PROFILE_PICTURE_SIZE = 256;

/** The most bytes a Profile picture may hold (ADR 0012, kept by ADR 0017): 200 KB. */
export const PROFILE_PICTURE_MAX_BYTES = 204_800;

export const PROFILE_PICTURE_TYPE = "image/webp";

export const ProfilePictureBytes = Schema.Uint8Array.pipe(
  HttpApiSchema.asUint8Array({ contentType: PROFILE_PICTURE_TYPE })
);

/**
 * Where a User's Profile picture loads from, which changes with its bytes;
 * `null` for none.
 */
export const PictureUrl = Schema.NullOr(Schema.String);

export const ProfilePictureUrl = Schema.Struct({ pictureUrl: Schema.String });

/** The body is not a WebP, by its first bytes. */
export const PictureNotWebp = Schema.TaggedStruct("PictureNotWebp", {});

/**
 * The WebP is not the size its picture takes: `PROFILE_PICTURE_SIZE` pixels on
 * each side for a Profile picture, within `WISH_PICTURE_MAX_SIDE` for a Wish
 * picture.
 */
export const PictureWrongSize = Schema.TaggedStruct("PictureWrongSize", {});

export const PictureTooLarge = Schema.TaggedStruct("PictureTooLarge", {});
