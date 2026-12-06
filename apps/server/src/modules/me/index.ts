import { Layer } from "effect";

import { Users } from "#/modules/auth/index.ts";
import { MeHandlers } from "#/modules/me/lib/handlers.ts";
import { Me } from "#/modules/me/lib/service.ts";
import {
  PictureBodyLimitLive,
  ProfilePictures,
} from "#/modules/profile-pictures/index.ts";

export const MeModule = MeHandlers.pipe(
  Layer.provide([
    Me.layer,
    Users.layer,
    ProfilePictures.layer,
    PictureBodyLimitLive,
  ])
);
