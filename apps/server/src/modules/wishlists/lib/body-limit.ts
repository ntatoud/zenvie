import { Layer } from "effect";

import {
  WISH_PICTURE_MAX_BYTES,
  WishPictureBodyLimit,
} from "@zenvie/contracts/wishlists/wish-picture";

import { limitBodyTo } from "#/modules/files/index.ts";

export const WishPictureBodyLimitLive = Layer.succeed(
  WishPictureBodyLimit,
  limitBodyTo(WISH_PICTURE_MAX_BYTES)
);
