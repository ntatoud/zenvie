import { api } from "#/lib/api.ts";

/**
 * What every mutation of a Wish reads again: the Wishes of My Wishlist and
 * its History, since archiving and restoring move a Wish from one to the
 * other.
 */
export const WISH_KEYS = [
  api.wishlists.wishes.key(),
  api.wishlists.history.key(),
] as const;
