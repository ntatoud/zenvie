import { Effect, Option } from "effect";

import {
  PictureNotWebp,
  PictureTooLarge,
  PictureWrongSize,
} from "@zenvie/contracts/profile-pictures/profile-picture";

import { webpSize } from "#/modules/files/lib/webp.ts";

/**
 * Checks an uploaded picture again, whatever the browser said: at most
 * `maxBytes`, a whole WebP, and of a size `fits` takes.
 */
export const checkWebp = (
  bytes: Uint8Array,
  maxBytes: number,
  fits: (size: { readonly height: number; readonly width: number }) => boolean
) => {
  if (bytes.length > maxBytes) {
    return Effect.fail(PictureTooLarge.make({}));
  }

  const size = webpSize(bytes);

  if (Option.isNone(size)) {
    return Effect.fail(PictureNotWebp.make({}));
  }

  return fits(size.value)
    ? Effect.void
    : Effect.fail(PictureWrongSize.make({}));
};
