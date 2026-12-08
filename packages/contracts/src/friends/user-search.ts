import { Schema, SchemaTransformation } from "effect";

import { PictureUrl } from "#/profile-pictures/profile-picture.ts";

/** The fewest characters a User search query holds, once trimmed. */
export const USER_SEARCH_MIN_LENGTH = 3;

export const USER_SEARCH_MAX_LENGTH = 50;

/** The most Users one User search answers; past it, the User types more. */
export const USER_SEARCH_LIMIT = 20;

export const UserSearchQuery = Schema.String.pipe(
  Schema.decode(SchemaTransformation.trim())
).check(
  Schema.isMinLength(USER_SEARCH_MIN_LENGTH),
  Schema.isMaxLength(USER_SEARCH_MAX_LENGTH),
  // WARNING: Postgres refuses a NUL in text, so refuse it here or the API answers 500, not 400.
  Schema.makeFilter((value: string) => !value.includes("\u0000"))
);

/**
 * How a found User stands with the searcher: `friend`; `sent`, a Friend
 * request the searcher sent them; `received`, one they sent the searcher, who
 * has not declined it; `none` otherwise.
 */
export const UserRelation = Schema.Literals([
  "none",
  "friend",
  "sent",
  "received",
]);

/**
 * A User a User search found, with the URL of their Profile picture (`null`
 * for none), and how they stand with the searcher.
 */
export const FoundUser = Schema.Struct({
  displayName: Schema.String,
  handle: Schema.String,
  id: Schema.String,
  pictureUrl: PictureUrl,
  relation: UserRelation,
});

/**
 * The Users a User search found, at most `USER_SEARCH_LIMIT`; `hasMore` when
 * more match than it holds.
 */
export const UserSearch = Schema.Struct({
  hasMore: Schema.Boolean,
  users: Schema.Array(FoundUser),
});
