import type { OpenedFriendWishlist } from "@zenvie/contracts/wishlists/friend-wishlist";

/** A Friend's Wishlist as the API sends it. */
export type FriendWishlistJson = typeof OpenedFriendWishlist.Encoded;

export type FriendWishJson = FriendWishlistJson["wishlist"]["wishes"][number];

export type SecretWishJson =
  FriendWishlistJson["wishlist"]["secretWishes"][number];

type ReservationJson = NonNullable<FriendWishJson["reservation"]>;

export const WISHLIST_ID = "0196f0c4-0000-7000-8000-00000000000a";

export const ALICE = {
  displayName: "Alice",
  handle: "alice",
  id: "0196f0c4-0000-7000-8000-00000000a11c",
  pictureHash: null,
} as const;

/** The signed-in User, as a Reservation names them. */
export const ME = {
  displayName: "Me",
  id: "0196f0c4-0000-7000-8000-0000000000e0",
} as const;

export const BOB = {
  displayName: "Bob",
  id: "0196f0c4-0000-7000-8000-0000000000b0",
} as const;

/** A Wish of Alice's, titled "A lamp" and not reserved, unless `overrides` say otherwise. */
export const friendWish = (
  overrides: Partial<FriendWishJson> = {}
): FriendWishJson => ({
  contentUpdatedAt: new Date("2026-11-30T10:00:00.000Z"),
  createdAt: new Date("2026-11-30T10:00:00.000Z"),
  id: "0196f0c4-0000-7000-8000-000000000b01",
  imageUrl: null,
  note: null,
  price: null,
  reservation: null,
  title: "A lamp",
  url: null,
  ...overrides,
});

/** Bob's Reservation, unless `overrides` say otherwise. */
export const reservation = (
  overrides: Partial<ReservationJson> = {}
): ReservationJson => ({
  comment: null,
  isMine: false,
  reserver: BOB,
  updatedSinceReserved: false,
  ...overrides,
});

/** The signed-in User's own Reservation. */
export const myReservation = (
  overrides: Partial<ReservationJson> = {}
): ReservationJson => reservation({ isMine: true, reserver: ME, ...overrides });

/** Alice's Wishlist "Birthday", shared with all her Friends, unless `overrides` say otherwise. */
export const friendWishlist = (
  overrides: Partial<FriendWishlistJson["wishlist"]> = {}
): FriendWishlistJson => ({
  owner: ALICE,
  wishlist: {
    currency: "EUR",
    id: WISHLIST_ID,
    name: "Birthday",
    secretWishes: [],
    sharedWithAllFriends: true,
    wishes: [],
    ...overrides,
  },
});
