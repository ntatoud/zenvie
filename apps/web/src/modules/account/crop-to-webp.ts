import {
  PROFILE_PICTURE_SIZE,
  PROFILE_PICTURE_TYPE,
} from "@zenvie/contracts/profile-pictures/profile-picture";
import type { ImageCropArea } from "@zenvie/ui/image-cropper";

const QUALITY = 0.85;
const WASM_QUALITY_SCALE = 100;

const encodeInWasm = async (
  context: OffscreenCanvasRenderingContext2D,
  quality: number
) => {
  const { default: encode } = await import("@jsquash/webp/encode");

  const { height, width } = context.canvas;

  return await encode(context.getImageData(0, 0, width, height), {
    quality: quality * WASM_QUALITY_SCALE,
  });
};

/**
 * What the canvas encoded as the bytes of a WebP: its own, or, where it
 * answered another type, the canvas's pixels encoded in WebAssembly at the
 * same `quality`, from 0 to 1.
 */
export const webpBytesOf = async (
  encoded: Blob,
  context: OffscreenCanvasRenderingContext2D,
  quality = QUALITY
) =>
  new Uint8Array(
    encoded.type === PROFILE_PICTURE_TYPE
      ? await encoded.arrayBuffer()
      : await encodeInWasm(context, quality)
  );

/**
 * The `area` of the image at `src`, resized to a Profile picture's square and
 * encoded as WebP: the bytes the server takes.
 */
export const cropToWebp = async (src: string, area: ImageCropArea) => {
  const image = new Image();

  image.src = src;
  await image.decode();

  const canvas = new OffscreenCanvas(
    PROFILE_PICTURE_SIZE,
    PROFILE_PICTURE_SIZE
  );

  const context = canvas.getContext("2d");

  if (context === null) {
    throw new Error("The browser gave no 2D canvas.");
  }

  context.imageSmoothingQuality = "high";
  context.drawImage(
    image,
    area.x,
    area.y,
    area.width,
    area.height,
    0,
    0,
    PROFILE_PICTURE_SIZE,
    PROFILE_PICTURE_SIZE
  );

  const blob = await canvas.convertToBlob({
    quality: QUALITY,
    type: PROFILE_PICTURE_TYPE,
  });

  return await webpBytesOf(blob, context);
};
