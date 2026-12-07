import { Effect } from "effect";

import { FileStore } from "#/modules/files/index.ts";

/**
 * Scoped to its User, so deleting it never breaks another User's picture, and
 * named by its hash, so its URL changes with its bytes (ADR 0017).
 */
export const profilePictureKey = (userId: string, pictureHash: string) =>
  `profile/${userId}/${pictureHash}.webp`;

export const makePictureUrls = Effect.gen(function* makePictureUrls() {
  const files = yield* FileStore;

  const urlOf = (userId: string, pictureHash: string | null) =>
    pictureHash === null
      ? null
      : files.urlOf(profilePictureKey(userId, pictureHash));

  return {
    urlOf,
    withPictureUrl: <
      A extends { readonly id: string; readonly pictureHash: string | null },
    >({
      pictureHash,
      ...user
    }: A) => ({ ...user, pictureUrl: urlOf(user.id, pictureHash) }),
  };
});
