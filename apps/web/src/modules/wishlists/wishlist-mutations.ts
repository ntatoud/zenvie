import { api } from "#/lib/api.ts";

/**
 * What a change of a Wish picture reads again, once the server has the
 * picture: the Wishes of My Wishlist, whose collection reads History too.
 */
export const WISH_KEYS = [api.wishlists.wishes.key()] as const;
