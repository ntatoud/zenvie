/** A Wishlist as the list of My Wishlists sends it. */
export interface ListedWishlistJson {
  readonly audience: { readonly kind: "all-friends" };
  readonly createdAt: string;
  readonly currency: string;
  readonly eventDate: string | null;
  readonly id: string;
  readonly isPast: boolean;
  readonly name: string;
  readonly wishCount: number;
}

export const BIRTHDAY_ID = "0196f0c4-0000-7000-8000-00000000000a";

export const birthday: ListedWishlistJson = {
  audience: { kind: "all-friends" },
  createdAt: "2026-11-30T10:00:00.000Z",
  currency: "EUR",
  eventDate: null,
  id: BIRTHDAY_ID,
  isPast: false,
  name: "Birthday",
  wishCount: 0,
};

export const christmas: ListedWishlistJson = {
  ...birthday,
  eventDate: "2026-12-25",
  id: "0196f0c4-0000-7000-8000-00000000000b",
  name: "Christmas",
  wishCount: 1,
};

/** The id the fake servers give a Wishlist created. */
export const CREATED_ID = "0196f0c4-0000-7000-8000-00000000000d";
