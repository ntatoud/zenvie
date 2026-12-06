import { Schema, SchemaTransformation } from "effect";

import { validationMessage } from "#/validation-message.ts";

export const RESERVATION_COMMENT_MAX_LENGTH = 500;

/**
 * The comment of a Reservation, which only Friends of the Owner see ("split
 * with Sam"): trimmed, up to 500 characters. Empty means none: the server
 * keeps `null`.
 */
export const ReservationComment = Schema.String.pipe(
  Schema.decode(SchemaTransformation.trim())
).check(
  Schema.isMaxLength(
    RESERVATION_COMMENT_MAX_LENGTH,
    validationMessage("validation_reservation_comment_too_long", {
      max: RESERVATION_COMMENT_MAX_LENGTH,
    })
  ),
  // Postgres refuses a NUL in `text`: refused here, it answers 400, not 500.
  Schema.makeFilter(
    (value: string) => !value.includes("\u0000"),
    validationMessage("validation_reservation_forbidden_character")
  )
);

export const ReservationInput = Schema.Struct({
  comment: Schema.NullOr(ReservationComment),
});

export const MyReservation = Schema.Struct({
  comment: Schema.NullOr(Schema.String),
  wishId: Schema.String,
});

export const WishAlreadyReserved = Schema.TaggedStruct(
  "WishAlreadyReserved",
  {}
);

/** The caller owns this Wish: an Owner never reserves on their own Wishlist. */
export const OwnWish = Schema.TaggedStruct("OwnWish", {});

export const WishArchived = Schema.TaggedStruct("WishArchived", {});

/**
 * The caller has no Reservation of this Wish: nobody reserved it, or someone
 * else did.
 */
export const ReservationNotFound = Schema.TaggedStruct(
  "ReservationNotFound",
  {}
);
