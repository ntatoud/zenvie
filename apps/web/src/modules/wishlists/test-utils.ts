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

export const CREATED_ID = "0196f0c4-0000-7000-8000-00000000000d";

export interface OwnedWishJson {
  readonly contentUpdatedAt: string;
  readonly createdAt: string;
  readonly id: string;
  readonly imageUrl: string | null;
  readonly note: string | null;
  readonly pictureUrl: string | null;
  readonly price: number | null;
  readonly title: string;
  readonly url: string | null;
}

export const bikeWish: OwnedWishJson = {
  contentUpdatedAt: "2026-11-30T10:00:00.000Z",
  createdAt: "2026-11-30T10:00:00.000Z",
  id: "0196f0c4-0000-7000-8000-000000000b01",
  imageUrl: null,
  note: "The blue one",
  pictureUrl: null,
  price: 24_999,
  title: "A bike",
  url: null,
};

export const archivedBookWish = {
  ...bikeWish,
  archiveReason: "NoLongerWanted",
  archivedAt: "2026-11-30T12:00:00.000Z",
  id: "0196f0c4-0000-7000-8000-000000000b02",
  note: null,
  price: null,
  title: "A book",
};

export const ADDED_WISH_ID = "0196f0c4-0000-7000-8000-000000000b03";
