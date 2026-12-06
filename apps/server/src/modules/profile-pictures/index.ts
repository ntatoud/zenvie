import { Layer } from "effect";

import { ProfilePicturesHandlers } from "#/modules/profile-pictures/lib/handlers.ts";
import { ProfilePictures } from "#/modules/profile-pictures/lib/service.ts";

export const ProfilePicturesModule = ProfilePicturesHandlers.pipe(
  Layer.provide(ProfilePictures.layer)
);

export { ProfilePictures } from "#/modules/profile-pictures/lib/service.ts";

export { makePictureQueries } from "#/modules/profile-pictures/lib/queries.ts";

/** Refuses a picture body over the limit before it is read. */
export { PictureBodyLimitLive } from "#/modules/profile-pictures/lib/body-limit.ts";

export { seedProfilePictures } from "#/modules/profile-pictures/lib/seed.ts";
