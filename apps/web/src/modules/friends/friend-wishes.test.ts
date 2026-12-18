import { Schema } from "effect";
import { describe, expect, it } from "vite-plus/test";

import { FriendWish } from "@zenvie/contracts/wishlists/friend-wishlist";

import { splitByReservation } from "#/modules/friends/friend-wishes.ts";

const wish = (id: string, reserved: boolean) =>
  Schema.decodeUnknownSync(FriendWish)({
    contentUpdatedAt: new Date(),
    createdAt: new Date(),
    id,
    note: null,
    pictureUrl: null,
    price: null,
    reservation: reserved
      ? {
          comment: null,
          contributions: [],
          isMine: false,
          openToSharing: false,
          purchasePrice: null,
          reserver: { displayName: "Bob", id: "b" },
          updatedSinceReserved: false,
        }
      : null,
    title: id,
    url: null,
  });

describe(splitByReservation, () => {
  it("puts each Wish in its section and keeps their order", () => {
    const { available, reserved } = splitByReservation([
      wish("1", false),
      wish("2", true),
      wish("3", false),
      wish("4", true),
    ]);

    expect(available.map(({ id }) => id)).toStrictEqual(["1", "3"]);
    expect(reserved.map(({ id }) => id)).toStrictEqual(["2", "4"]);
  });
});
