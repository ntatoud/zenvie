import { Schema } from "effect";

import { Friend } from "@zenvie/contracts/friends/friend";
import {
  FriendSecretWish,
  FriendWish,
} from "@zenvie/contracts/wishlists/friend-wishlist";
import { ListedWishlist } from "@zenvie/contracts/wishlists/listed-wishlist";
import { OwnedWish } from "@zenvie/contracts/wishlists/wish";
import { m } from "@zenvie/i18n/messages";

export const SAMPLE_CURRENCY = "EUR";

const CREATED_AT = new Date("2026-01-01T00:00:00Z");

const IDS = {
  boots: "00000000-0000-4000-8000-000000000002",
  camera: "00000000-0000-4000-8000-000000000004",
  ines: "00000000-0000-4000-8000-000000000013",
  lea: "00000000-0000-4000-8000-000000000011",
  novel: "00000000-0000-4000-8000-000000000003",
  teapot: "00000000-0000-4000-8000-000000000001",
  tom: "00000000-0000-4000-8000-000000000012",
  tomsWishlist: "00000000-0000-4000-8000-000000000022",
  vinyl: "00000000-0000-4000-8000-000000000005",
  wishlist: "00000000-0000-4000-8000-000000000021",
} as const;

const wish = (id: string, title: string, price: number | null) => ({
  contentUpdatedAt: CREATED_AT,
  createdAt: CREATED_AT,
  id,
  note: null,
  pictureUrl: null,
  price,
  title,
  url: null,
});

const PRICES = {
  boots: 12_000,
  novel: 2200,
  teapot: 4500,
  vinyl: 3500,
} as const;

const teapot = () =>
  wish(IDS.teapot, m.tour_sample_wish_teapot(), PRICES.teapot);

const boots = () => wish(IDS.boots, m.tour_sample_wish_boots(), PRICES.boots);
const novel = () => wish(IDS.novel, m.tour_sample_wish_novel(), PRICES.novel);

export const sampleOwnedWishes = () =>
  [teapot(), boots(), novel()].map((sample) =>
    Schema.decodeUnknownSync(OwnedWish)(sample)
  );

export const sampleOwnedBoots = () =>
  Schema.decodeUnknownSync(OwnedWish)(boots());

export const sampleReservedBoots = () =>
  Schema.decodeUnknownSync(FriendWish)({
    ...boots(),
    reservation: {
      comment: m.tour_sample_reservation_comment(),
      contributions: [],
      isMine: false,
      openToSharing: false,
      purchasePrice: null,
      reserver: { displayName: m.tour_sample_friend_lea(), id: IDS.lea },
      updatedSinceReserved: false,
    },
  });

export const sampleSecretWishes = () => [
  Schema.decodeUnknownSync(FriendSecretWish)({
    ...wish(IDS.camera, m.tour_sample_wish_camera(), null),
    addedBy: { displayName: "", id: "" },
    isMine: true,
    reservation: null,
  }),
  Schema.decodeUnknownSync(FriendSecretWish)({
    ...wish(IDS.vinyl, m.tour_sample_wish_vinyl(), PRICES.vinyl),
    addedBy: { displayName: m.tour_sample_friend_lea(), id: IDS.lea },
    isMine: false,
    reservation: {
      comment: null,
      contributions: [],
      isMine: false,
      openToSharing: false,
      purchasePrice: null,
      reserver: { displayName: m.tour_sample_friend_ines(), id: IDS.ines },
      updatedSinceReserved: false,
    },
  }),
];

export const sampleFriendWishlistTarget = () => ({
  currency: SAMPLE_CURRENCY,
  handle: "tom",
  ownerName: m.tour_sample_friend_tom(),
  wishlistId: IDS.tomsWishlist,
});

export const sampleWishlist = () =>
  Schema.decodeUnknownSync(ListedWishlist)({
    audience: {
      circleIds: [IDS.wishlist],
      friendCount: 2,
      friendIds: [],
      kind: "some",
    },
    createdAt: CREATED_AT,
    currency: SAMPLE_CURRENCY,
    eventDate: null,
    id: IDS.wishlist,
    isPast: false,
    name: m.tour_sample_wishlist(),
    wishCount: 3,
  });

const friend = (id: string, displayName: string, handle: string) =>
  Schema.decodeUnknownSync(Friend)({
    displayName,
    friendsSince: CREATED_AT,
    handle,
    id,
    pictureUrl: null,
  });

export const sampleFriends = () => [
  friend(IDS.lea, m.tour_sample_friend_lea(), "lea"),
  friend(IDS.tom, m.tour_sample_friend_tom(), "tom"),
  friend(IDS.ines, m.tour_sample_friend_ines(), "ines"),
];
