import { createHash } from "node:crypto";

import type { FileStore } from "#/modules/files/lib/service.ts";

const HASH_LENGTH = 32;

/** The hash a picture's key and URL carry: the start of its SHA-256. */
export const pictureHashOf = (bytes: Uint8Array) =>
  createHash("sha256").update(bytes).digest("hex").slice(0, HASH_LENGTH);

/**
 * Swaps the `pictureHash` of a row of `id` for the URL of the object
 * `keyOf` names, `null` while it has none.
 */
export const withPictureUrlOf =
  (
    files: FileStore["Service"],
    keyOf: (id: string, pictureHash: string) => string
  ) =>
  <A extends { readonly id: string; readonly pictureHash: string | null }>({
    pictureHash,
    ...row
  }: A) => ({
    ...row,
    pictureUrl:
      pictureHash === null ? null : files.urlOf(keyOf(row.id, pictureHash)),
  });
