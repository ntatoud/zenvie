import { Layer } from "effect";

import { PictureBodyLimit } from "@zenvie/contracts/profile-pictures/body-limit";
import { PROFILE_PICTURE_MAX_BYTES } from "@zenvie/contracts/profile-pictures/profile-picture";

import { limitBodyTo } from "#/modules/files/index.ts";

export const PictureBodyLimitLive = Layer.succeed(
  PictureBodyLimit,
  limitBodyTo(PROFILE_PICTURE_MAX_BYTES)
);
