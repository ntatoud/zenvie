import { Schema } from "effect";
import { describe, expect, it } from "vite-plus/test";

import { Circle } from "@zenvie/contracts/circles/circle";
import { Friend } from "@zenvie/contracts/friends/friend";
import { Notification } from "@zenvie/contracts/notifications/notification";
import { ArchivedWish } from "@zenvie/contracts/wishlists/archived-wish";
import {
  FriendWishlistList,
  OpenedFriendWishlist,
} from "@zenvie/contracts/wishlists/friend-wishlist";
import { ListedWishlist } from "@zenvie/contracts/wishlists/listed-wishlist";
import {
  ReservedGroup,
  ReservedWish,
} from "@zenvie/contracts/wishlists/reserved";
import { OwnedWish } from "@zenvie/contracts/wishlists/wish";

import { COPY_SCHEMA_VERSION } from "#/lib/local-database.ts";

const KEPT = {
  ArchivedWish,
  Circle,
  Friend,
  FriendWishlistList,
  ListedWishlist,
  Notification,
  OpenedFriendWishlist,
  OwnedWish,
  ReservedGroup,
  ReservedWish,
};

const fingerprintOfRows = async () => {
  const schemas = Object.entries(KEPT).map(([name, schema]) => [
    name,
    Schema.toJsonSchemaDocument(Schema.toEncoded(schema)),
  ]);

  const bytes = new TextEncoder().encode(JSON.stringify(schemas));
  const digest = await crypto.subtle.digest("SHA-256", bytes);

  return Buffer.from(digest).toString("hex").slice(0, 16);
};

describe("the copy on the device", () => {
  it("raises COPY_SCHEMA_VERSION with any change to the shape of the rows it keeps", async () => {
    expect({
      fingerprint: await fingerprintOfRows(),
      schemaVersion: COPY_SCHEMA_VERSION,
    }).toStrictEqual({ fingerprint: "a025f6c325990be8", schemaVersion: 3 });
  });
});
