import { Schema, SchemaTransformation } from "effect";

import { validationMessage } from "#/validation-message.ts";
import { WishlistId } from "#/wishlists/wishlist.ts";

export const TITLE_MAX_LENGTH = 200;

export const NOTE_MAX_LENGTH = 1000;

export const URL_MAX_LENGTH = 2048;

export const PRICE_MAX = 99_999_999;

const trimmed = Schema.String.pipe(Schema.decode(SchemaTransformation.trim()));

const withoutNul = Schema.makeFilter(
  (value: string) => !value.includes("\u0000"),
  validationMessage("validation_wish_forbidden_character")
);

/** The title of a Wish: trimmed, 1 to 200 characters. */
export const WishTitle = trimmed.check(
  Schema.isNonEmpty(validationMessage("validation_wish_title_required")),
  Schema.isMaxLength(
    TITLE_MAX_LENGTH,
    validationMessage("validation_wish_title_too_long", {
      max: TITLE_MAX_LENGTH,
    })
  ),
  withoutNul
);

/** The Owner's note on a Wish: trimmed, 1 to 1000 characters; none is `null`. */
export const WishNote = trimmed.check(
  Schema.isNonEmpty(),
  Schema.isMaxLength(
    NOTE_MAX_LENGTH,
    validationMessage("validation_wish_note_too_long", {
      max: NOTE_MAX_LENGTH,
    })
  ),
  withoutNul
);

const isWebUrl = (value: string) => {
  if (!URL.canParse(value)) {
    return false;
  }

  const { protocol } = new URL(value);

  return protocol === "http:" || protocol === "https:";
};

/** The link of a Wish: an `http` or `https` URL, trimmed, up to 2048 characters. */
export const WishUrl = trimmed.check(
  Schema.isMaxLength(
    URL_MAX_LENGTH,
    validationMessage("validation_wish_url_too_long", { max: URL_MAX_LENGTH })
  ),
  Schema.makeFilter(isWebUrl, validationMessage("validation_wish_url_invalid"))
);

/**
 * The price of a Wish, in minor units of the Wishlist's currency (cents of a
 * euro, yen): an integer from 0 to 99,999,999.
 */
export const WishPrice = Schema.Finite.check(
  Schema.isInt(validationMessage("validation_wish_price_invalid")),
  Schema.isBetween(
    { maximum: PRICE_MAX, minimum: 0 },
    validationMessage("validation_wish_price_too_high")
  )
);

/**
 * What the Owner writes of a Wish, to add it or to edit it. A plain struct: a
 * client sends an object literal.
 */
export const WishInput = Schema.Struct({
  note: Schema.NullOr(WishNote),
  price: Schema.NullOr(WishPrice),
  title: WishTitle,
  url: Schema.NullOr(WishUrl),
});

/**
 * A Wish as its Owner sees it: no Reservation field, so nothing the Owner
 * receives tells them a Wish is reserved. `contentUpdatedAt` moves only when
 * the title, link, price or note changes, not the Wish picture.
 */
export class OwnedWish extends Schema.Class<
  OwnedWish,
  { readonly brand: unique symbol }
>("OwnedWish")({
  contentUpdatedAt: Schema.DateTimeUtcFromDate,
  createdAt: Schema.DateTimeUtcFromDate,
  id: Schema.String,
  note: Schema.NullOr(Schema.String),
  pictureUrl: Schema.NullOr(Schema.String),
  price: Schema.NullOr(Schema.Finite),
  title: Schema.String,
  url: Schema.NullOr(Schema.String),
}) {}

/** The id of a Wish in a path: a UUID, or 400. */
export const WishId = Schema.String.check(Schema.isUUID());

/** Where to copy a Wish: one of the caller's live Wishlists, by its id. */
export const CopyWish = Schema.Struct({ wishlistId: WishlistId });

/**
 * No live Wish the caller may reach has this id: deleted, none, or another
 * User's (for a Reservation, a User who is not the caller's Friend).
 */
export const WishNotFound = Schema.TaggedStruct("WishNotFound", {});
