import { Schema } from "effect";

import { validationMessage } from "#/validation-message.ts";
import { ReservationComment } from "#/wishlists/reservation.ts";
import { PRICE_MAX, WishPrice } from "#/wishlists/wish.ts";

/**
 * The amount of a Contribution, in minor units of the Wishlist's currency: an
 * integer from 0 to 99,999,999, as a Wish's price.
 */
export const ContributionAmount = Schema.Finite.check(
  Schema.isInt(validationMessage("validation_wish_price_invalid")),
  Schema.isBetween(
    { maximum: PRICE_MAX, minimum: 0 },
    validationMessage("validation_contribution_amount_too_high")
  )
);

/**
 * What a Friend writes of their Contribution, to add it or to change it: an
 * optional amount, and an optional comment, trimmed, empty meaning none.
 */
export const ContributionInput = Schema.Struct({
  amount: Schema.NullOr(ContributionAmount),
  comment: Schema.NullOr(ReservationComment),
});

export const MyContribution = Schema.Struct({
  amount: Schema.NullOr(Schema.Int),
  comment: Schema.NullOr(Schema.String),
  wishId: Schema.String,
});

export const ReservationSharing = Schema.Struct({
  openToSharing: Schema.Boolean,
});

/**
 * Nobody reserved this Wish, or its Reservation is not open to sharing: no
 * Contribution can be added to it.
 */
export const NotOpenToSharing = Schema.TaggedStruct("NotOpenToSharing", {});

/** The caller made this Reservation: they never contribute to their own. */
export const OwnReservation = Schema.TaggedStruct("OwnReservation", {});

/** The caller already contributes to this Reservation: they change it instead. */
export const AlreadyContributing = Schema.TaggedStruct(
  "AlreadyContributing",
  {}
);

/** The caller has no Contribution to the Reservation of this Wish. */
export const ContributionNotFound = Schema.TaggedStruct(
  "ContributionNotFound",
  {}
);

/**
 * The Purchase price of a Reservation, which only the User who made it sets:
 * what they say the gift costs, in minor units of the Wishlist's currency, or
 * `null` for none.
 */
export const ReservationPurchasePrice = Schema.Struct({
  purchasePrice: Schema.NullOr(WishPrice),
});

/** A new or raised amount may take the Contributions up to it, never above. */
export const AbovePurchasePrice = Schema.TaggedStruct("AbovePurchasePrice", {});
