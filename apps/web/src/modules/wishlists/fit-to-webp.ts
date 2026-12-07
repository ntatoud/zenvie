import {
  WISH_PICTURE_MAX_BYTES,
  WISH_PICTURE_MAX_SIDE,
  WISH_PICTURE_TYPE,
} from "@zenvie/contracts/wishlists/wish-picture";

import { webpBytesOf } from "#/modules/account/crop-to-webp.ts";

const FIRST_QUALITY = 0.85;
const QUALITY_STEP = 0.15;
const LOWEST_QUALITY = 0.4;

/** The size of `width`×`height` scaled down to fit a Wish picture, never up. */
export const fittedSize = (width: number, height: number) => {
  const scale = Math.min(
    1,
    WISH_PICTURE_MAX_SIDE / width,
    WISH_PICTURE_MAX_SIDE / height
  );

  return {
    height: Math.max(1, Math.round(height * scale)),
    width: Math.max(1, Math.round(width * scale)),
  };
};

/**
 * The image at `src`, fitted inside a Wish picture's square keeping its
 * aspect ratio and encoded as WebP, at the best quality within the bytes the
 * server takes.
 */
export const fitToWebp = async (src: string) => {
  const image = new Image();

  image.src = src;
  await image.decode();

  const { height, width } = fittedSize(image.naturalWidth, image.naturalHeight);
  const canvas = new OffscreenCanvas(width, height);
  const context = canvas.getContext("2d");

  if (context === null) {
    throw new Error("The browser gave no 2D canvas.");
  }

  context.imageSmoothingQuality = "high";
  context.drawImage(image, 0, 0, width, height);

  const encodeAt = async (
    quality: number
  ): Promise<Uint8Array<ArrayBuffer>> => {
    const bytes = await webpBytesOf(
      await canvas.convertToBlob({ quality, type: WISH_PICTURE_TYPE }),
      context
    );

    if (bytes.length <= WISH_PICTURE_MAX_BYTES) {
      return bytes;
    }

    if (quality - QUALITY_STEP < LOWEST_QUALITY) {
      throw new Error("The picture stays over the limit at every quality.");
    }

    return await encodeAt(quality - QUALITY_STEP);
  };

  return await encodeAt(FIRST_QUALITY);
};
