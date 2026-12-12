import { Schema } from "effect";

import { PictureUrl } from "#/profile-pictures/profile-picture.ts";
import { OwnedWish } from "#/wishlists/wish.ts";

const Someone = Schema.Struct({
  displayName: Schema.String,
  id: Schema.String,
});

/**
 * A Friend's share in someone else's Reservation: `amount` in minor units of
 * the Wishlist's currency, or `null`, and whether the caller made it.
 */
export const FriendContribution = Schema.Struct({
  amount: Schema.NullOr(Schema.Int),
  comment: Schema.NullOr(Schema.String),
  contributor: Someone,
  isMine: Schema.Boolean,
});

/**
 * Who reserved a Wish, their comment, and whether the caller made it. Only a
 * Friend of the Owner ever receives one, never the Owner.
 * `updatedSinceReserved` is set on the caller's own Reservation once the
 * Owner changed the Wish's content after it; always false on another's.
 * `openToSharing` and `contributions`, oldest first, stay false and empty
 * while the `contributions` Feature flag is off.
 */
export const FriendReservation = Schema.Struct({
  comment: Schema.NullOr(Schema.String),
  contributions: Schema.Array(FriendContribution),
  isMine: Schema.Boolean,
  openToSharing: Schema.Boolean,
  reserver: Someone,
  updatedSinceReserved: Schema.Boolean,
});

/**
 * A Wish as a Friend of its Owner sees it: what its Owner sees, and its
 * Reservation, `null` while nobody has reserved it.
 */
export class FriendWish extends Schema.Class<
  FriendWish,
  { readonly brand: unique symbol }
>("FriendWish")({
  ...OwnedWish.fields,
  reservation: Schema.NullOr(FriendReservation),
}) {}

/**
 * A Secret Wish as the Friends of its Owner see it: a Friend's Wish, with
 * the Friend who added it, and whether the caller did. Only Friends in the
 * Wishlist's Audience ever receive one, never the Owner.
 */
export const FriendSecretWish = Schema.Struct({
  ...FriendWish.fields,
  addedBy: Someone,
  isMine: Schema.Boolean,
});

const WishlistOwner = Schema.Struct({
  displayName: Schema.String,
  handle: Schema.String,
  id: Schema.String,
  pictureUrl: PictureUrl,
});

/**
 * What a Friend sees of each of their Wishlists, open or listed.
 * `sharedWithAllFriends` is all a Friend learns of its Audience: no Circle,
 * and nobody else in it, is ever named.
 */
export const FriendWishlistHeader = Schema.Struct({
  currency: Schema.String,
  id: Schema.String,
  name: Schema.String,
  sharedWithAllFriends: Schema.Boolean,
});

const OpenWishlist = Schema.Struct({
  ...FriendWishlistHeader.fields,
  secretWishes: Schema.Array(FriendSecretWish),
  wishes: Schema.Array(FriendWish),
});

export const OpenedFriendWishlist = Schema.Struct({
  owner: WishlistOwner,
  wishlist: OpenWishlist,
});

/**
 * A Friend's live Wishlist in a list: `eventDate` is `YYYY-MM-DD` or `null`,
 * and `isPast` is true once that date is before today (UTC). `wishCount`
 * counts its Owner's live Wishes, never a Secret Wish.
 */
export const FriendWishlistSummary = Schema.Struct({
  ...FriendWishlistHeader.fields,
  eventDate: Schema.NullOr(Schema.String),
  isPast: Schema.Boolean,
  wishCount: Schema.Int,
});

/**
 * A Friend and their live Wishlists: upcoming dated ones, soonest first; then
 * undated ones, newest first; then past ones, most recent date first.
 */
export const FriendWishlistList = Schema.Struct({
  owner: WishlistOwner,
  wishlists: Schema.Array(FriendWishlistSummary),
});
