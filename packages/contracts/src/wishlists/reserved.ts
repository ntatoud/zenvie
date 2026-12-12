import { Schema } from "effect";

import { ArchiveReason } from "#/wishlists/archived-wish.ts";

/**
 * Where the Wish of a Reservation stands. Only `Active` can be cancelled; a
 * deleted Wish or Wishlist leaves a trace until the reserver dismisses it.
 */
export const ReservedWishState = Schema.Union([
  Schema.TaggedStruct("Active", {}),
  Schema.TaggedStruct("Archived", { reason: ArchiveReason }),
  Schema.TaggedStruct("WishDeleted", {}),
  Schema.TaggedStruct("WishlistDeleted", {}),
]);

/**
 * One of the caller's Reservations, as its author sees it in Reserved, or
 * one of their Contributions: then `contribution` holds its amount and who
 * reserved the Wish, and `comment` is the Contribution's. The Wishlist's name
 * survives its deletion. `updatedSinceReserved`: the Owner
 * changed the Wish's content after the Reservation. `secret`: a Secret Wish a
 * Friend added, which its Owner never learns of.
 */
export const ReservedWish = Schema.Struct({
  comment: Schema.NullOr(Schema.String),
  contribution: Schema.NullOr(
    Schema.Struct({
      amount: Schema.NullOr(Schema.Int),
      reserver: Schema.Struct({
        displayName: Schema.String,
        id: Schema.String,
      }),
    })
  ),
  currency: Schema.String,
  note: Schema.NullOr(Schema.String),
  pictureUrl: Schema.NullOr(Schema.String),
  price: Schema.NullOr(Schema.Finite),
  secret: Schema.Boolean,
  state: ReservedWishState,
  title: Schema.String,
  updatedSinceReserved: Schema.Boolean,
  url: Schema.NullOr(Schema.String),
  wishId: Schema.String,
  wishlistName: Schema.String,
});

export const ReservedGroup = Schema.Struct({
  owner: Schema.Struct({
    displayName: Schema.String,
    handle: Schema.String,
    id: Schema.String,
  }),
  reservations: Schema.Array(ReservedWish),
});

/**
 * The Wish of this Reservation is still on its Wishlist, archived or not:
 * only a Reservation of a deleted Wish or Wishlist can be dismissed.
 */
export const ReservationStillLive = Schema.TaggedStruct(
  "ReservationStillLive",
  {}
);
