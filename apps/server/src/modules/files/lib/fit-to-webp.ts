import { Effect } from "effect";
import sharp from "sharp";

import { PictureCopyFailed } from "#/modules/files/lib/picture-copy-failed.ts";

const BEST_QUALITY = 80;

const LOWEST_QUALITY = 40;

const QUALITY_STEP = 20;

const MAX_INPUT_PIXELS = 50_000_000;

export interface PictureLimits {
  readonly maxBytes: number;
  readonly maxSide: number;
}

const encode = (bytes: Uint8Array, maxSide: number, quality: number) =>
  Effect.tryPromise({
    catch: (cause) =>
      new PictureCopyFailed({
        reason: `not readable as an image: ${String(cause)}`,
      }),
    try: async () =>
      new Uint8Array(
        await sharp(bytes, { limitInputPixels: MAX_INPUT_PIXELS })
          .rotate()
          .resize({
            fit: "inside",
            height: maxSide,
            width: maxSide,
            withoutEnlargement: true,
          })
          .webp({ quality })
          .toBuffer()
      ),
  });

const firstFitting = (
  bytes: Uint8Array,
  limits: PictureLimits,
  quality: number
): Effect.Effect<Uint8Array, PictureCopyFailed> =>
  quality < LOWEST_QUALITY
    ? Effect.fail(
        new PictureCopyFailed({ reason: `no WebP within ${limits.maxBytes}` })
      )
    : encode(bytes, limits.maxSide, quality).pipe(
        Effect.filterOrElse(
          (webp) => webp.length <= limits.maxBytes,
          () => firstFitting(bytes, limits, quality - QUALITY_STEP)
        )
      );

/**
 * An image of any format sharp reads, its first frame turned upright, fitted
 * inside `maxSide`×`maxSide` and encoded as a WebP of at most `maxBytes`, at
 * the best quality that fits.
 */
export const fitToWebp = (bytes: Uint8Array, limits: PictureLimits) =>
  firstFitting(bytes, limits, BEST_QUALITY);
