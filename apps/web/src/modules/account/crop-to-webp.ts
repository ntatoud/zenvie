import {
  PROFILE_PICTURE_SIZE,
  PROFILE_PICTURE_TYPE,
} from "@zenvie/contracts/profile-pictures/profile-picture";
import type { ImageCropArea } from "@zenvie/ui/image-cropper";

// A photo cropped to 256×256 weighs about 15 KB at this quality (ADR 0012).
const QUALITY = 0.85;
const WASM_QUALITY = 85;

/**
 * The canvas's pixels as WebP, through libwebp compiled to WebAssembly: for a
 * browser whose canvas encodes no WebP (Safari answers a PNG instead). Loaded
 * only there.
 */
const encodeInWasm = async (context: OffscreenCanvasRenderingContext2D) => {
  const { default: encode } = await import("@jsquash/webp/encode");

  return await encode(
    context.getImageData(0, 0, PROFILE_PICTURE_SIZE, PROFILE_PICTURE_SIZE),
    { quality: WASM_QUALITY }
  );
};

/**
 * What the canvas encoded as the bytes of a WebP: its own, or, where it
 * answered another type, the canvas's pixels encoded in WebAssembly.
 */
export const webpBytesOf = async (
  encoded: Blob,
  context: OffscreenCanvasRenderingContext2D
): Promise<Uint8Array<ArrayBuffer>> =>
  new Uint8Array(
    encoded.type === PROFILE_PICTURE_TYPE
      ? await encoded.arrayBuffer()
      : await encodeInWasm(context)
  );

/**
 * The `area` of the image at `src`, resized to a Profile picture's square and
 * encoded as WebP: the bytes the server takes.
 */
export const cropToWebp = async (
  src: string,
  area: ImageCropArea
): Promise<Uint8Array<ArrayBuffer>> => {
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
