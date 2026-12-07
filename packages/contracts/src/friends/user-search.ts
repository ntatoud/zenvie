import { Schema, SchemaTransformation } from "effect";

import { PictureHash } from "#/profile-pictures/profile-picture.ts";

/** The fewest characters a User search query holds, once trimmed. */
export const USER_SEARCH_MIN_LENGTH = 3;

export const USER_SEARCH_MAX_LENGTH = 50;

/** The most Users one User search answers; past it, the User types more. */
export const USER_SEARCH_LIMIT = 20;

export const UserSearchQuery = Schema.String.pipe(
  Schema.decode(SchemaTransformation.trim())
).check(
  Schema.isMinLength(USER_SEARCH_MIN_LENGTH),
  Schema.isMaxLength(USER_SEARCH_MAX_LENGTH)
);

/**
 * A User a User search found, with the hash of their Profile picture (`null`
 * for none), and whether they are the searcher's Friend.
 */
export const FoundUser = Schema.Struct({
  displayName: Schema.String,
  handle: Schema.String,
  id: Schema.String,
  isFriend: Schema.Boolean,
  pictureHash: PictureHash,
});

/**
 * The Users a User search found, at most `USER_SEARCH_LIMIT`; `hasMore` when
 * more match than it holds.
 */
export const UserSearch = Schema.Struct({
  hasMore: Schema.Boolean,
  users: Schema.Array(FoundUser),
});
