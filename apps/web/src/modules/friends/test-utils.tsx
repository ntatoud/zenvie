import { QueryClient } from "@tanstack/react-query";

import type { User } from "@zenvie/contracts/auth/current-user";
import type { OpenedFriendWishlist } from "@zenvie/contracts/wishlists/friend-wishlist";

import { currentUserQueryOptions } from "#/modules/auth/current-user.ts";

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
  pictureUrl: null,
} as const;

export const ME = {
  displayName: "Me",
  id: "0196f0c4-0000-7000-8000-0000000000e0",
} as const;

/** A client signed in as `ME`, as `_authenticated` leaves it; no delay before a retry. */
export const signedInClient = () => {
  const client = new QueryClient({
    defaultOptions: { queries: { retryDelay: 0 } },
  });

  const user = {
    ...ME,
    email: "me@example.com",
    findableByName: true,
    handle: "me",
    pictureUrl: null,
    role: null,
  } satisfies typeof User.Type;

  client.setQueryData(currentUserQueryOptions.queryKey, user);

  return client;
};

export const BOB = {
  displayName: "Bob",
  id: "0196f0c4-0000-7000-8000-0000000000b0",
} as const;

/** A Wish of Alice's, titled "A lamp" and not reserved, unless `overrides` say otherwise. */
export const friendWish = (overrides: Partial<FriendWishJson> = {}) =>
  ({
    contentUpdatedAt: new Date("2026-11-30T10:00:00.000Z"),
    createdAt: new Date("2026-11-30T10:00:00.000Z"),
    id: "0196f0c4-0000-7000-8000-000000000b01",
    note: null,
    pictureUrl: null,
    price: null,
    reservation: null,
    title: "A lamp",
    url: null,
    ...overrides,
  }) satisfies FriendWishJson;

/** Bob's Reservation, unless `overrides` say otherwise. */
export const reservation = (overrides: Partial<ReservationJson> = {}) =>
  ({
    comment: null,
    contributions: [],
    isMine: false,
    openToSharing: false,
    purchasePrice: null,
    reserver: BOB,
    updatedSinceReserved: false,
    ...overrides,
  }) satisfies ReservationJson;

export const myReservation = (overrides: Partial<ReservationJson> = {}) =>
  reservation({ isMine: true, reserver: ME, ...overrides });

/** Alice's Wishlist "Birthday", shared with all her Friends, unless `overrides` say otherwise. */
export const friendWishlist = (
  overrides: Partial<FriendWishlistJson["wishlist"]> = {}
) =>
  ({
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
  }) satisfies FriendWishlistJson;
