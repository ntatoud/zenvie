import { Layer } from "effect";

import { Users } from "#/modules/auth/index.ts";
import { MeHandlers } from "#/modules/me/lib/handlers.ts";
import { Me } from "#/modules/me/lib/service.ts";
import {
  PictureBodyLimitLive,
  ProfilePictures,
} from "#/modules/profile-pictures/index.ts";

/**
 * The signed-in User's endpoints of the `Api`, under `/api/me`: its own `Me`
 * (the Data export, deleting the User), the auth module's `Users` (Handle,
 * display name) and the profile-pictures module's `ProfilePictures`. Requires the database,
 * `withAuth` around the Api routes, and `AuthenticatedLive`.
 */
export const MeModule = MeHandlers.pipe(
  Layer.provide([
    Me.layer,
    Users.layer,
    ProfilePictures.layer,
    PictureBodyLimitLive,
  ])
);
