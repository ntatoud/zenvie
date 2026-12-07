const VP8X_CHUNK_BYTES = 10;
const FLAGS_BYTES = 4;
const RIFF_HEADER_BYTES = 8;
const CHUNK_HEADER_BYTES = 8;

export const WEBP_IMAGE_AT = 30;

const BYTE = 256;
const SIXTEEN_BITS = 65_536;
const TWENTY_FOUR_BITS = 16_777_216;

const uint24 = (value: number) => [
  value % BYTE,
  Math.floor(value / BYTE) % BYTE,
  Math.floor(value / SIXTEEN_BITS),
];

const uint32 = (value: number) => [
  ...uint24(value % TWENTY_FOUR_BITS),
  Math.floor(value / TWENTY_FOUR_BITS),
];

const ascii = (text: string) => [...new TextEncoder().encode(text)];

/**
 * A WebP of `width`×`height` by its `VP8X` header, `length` bytes long: the
 * size the server reads, with no pixels to decode.
 */
export const extendedWebp = (width: number, height: number, length = 64) => {
  const webp = new Uint8Array(length);

  webp.set([
    ...ascii("RIFF"),
    ...uint32(length - RIFF_HEADER_BYTES),
    ...ascii("WEBPVP8X"),
    ...uint32(VP8X_CHUNK_BYTES),
    ...Array.from({ length: FLAGS_BYTES }, () => 0),
    ...uint24(width - 1),
    ...uint24(height - 1),
    ...ascii("VP8L"),
    ...uint32(length - WEBP_IMAGE_AT - CHUNK_HEADER_BYTES),
  ]);

  return webp;
};

/** `webp` cut or padded to `length` bytes, its RIFF size saying so. */
export const resizedWebp = (webp: Uint8Array, length: number) => {
  const copy = new Uint8Array(length);

  copy.set(webp.subarray(0, length));
  copy.set(uint32(length - RIFF_HEADER_BYTES), ascii("RIFF").length);

  return copy;
};
