import { Schema } from "effect";
import { HttpApiSchema } from "effect/http-api";

export const PROFILE_PICTURE_SIZE = 256;

/** The most bytes a Profile picture may hold (ADR 0012): 200 KB. */
export const PROFILE_PICTURE_MAX_BYTES = 204_800;

export const PROFILE_PICTURE_TYPE = "image/webp";

export const ProfilePictureBytes = Schema.Uint8Array.pipe(
  HttpApiSchema.asUint8Array({ contentType: PROFILE_PICTURE_TYPE })
);

/** The hash of a User's Profile picture, which its URL carries; `null` for none. */
export const PictureHash = Schema.NullOr(Schema.String);

export const ProfilePictureHash = Schema.Struct({ pictureHash: Schema.String });

/** The body is not a WebP, by its first bytes. */
export const PictureNotWebp = Schema.TaggedStruct("PictureNotWebp", {});

/** The WebP is not `PROFILE_PICTURE_SIZE` pixels on each side. */
export const PictureWrongSize = Schema.TaggedStruct("PictureWrongSize", {});

export const PictureTooLarge = Schema.TaggedStruct("PictureTooLarge", {});

/** The User has no Profile picture, or another one than the hash names. */
export const PictureNotFound = Schema.TaggedStruct("PictureNotFound", {});

export const profilePicturePath = (userId: string, pictureHash: string) =>
  `/api/users/${encodeURIComponent(userId)}/picture/${encodeURIComponent(pictureHash)}`;
