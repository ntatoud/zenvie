import { createHash } from "node:crypto";

import { Effect } from "effect";

import { FileStore } from "#/modules/files/index.ts";

const HASH_LENGTH = 32;

/** The hash a Profile picture's key and URL carry: the start of its SHA-256. */
export const pictureHashOf = (bytes: Uint8Array) =>
  createHash("sha256").update(bytes).digest("hex").slice(0, HASH_LENGTH);

/**
 * Scoped to its User, so deleting it never breaks another User's picture, and
 * named by its hash, so its URL changes with its bytes (ADR 0017).
 */
export const profilePictureKey = (userId: string, pictureHash: string) =>
  `profile/${userId}/${pictureHash}.webp`;

export const makePictureUrls = Effect.gen(function* makePictureUrls() {
  const files = yield* FileStore;

  const urlOf = (userId: string, pictureHash: string) =>
    files.urlOf(profilePictureKey(userId, pictureHash));

  return {
    urlOf,
    withPictureUrl: <
      A extends { readonly id: string; readonly pictureHash: string | null },
    >({
      pictureHash,
      ...user
    }: A) => ({
      ...user,
      pictureUrl: pictureHash === null ? null : urlOf(user.id, pictureHash),
    }),
  };
});
