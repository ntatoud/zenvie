import { Context, Schema } from "effect";

import { Role } from "#/auth/permissions.ts";
import { PictureUrl } from "#/profile-pictures/profile-picture.ts";

/**
 * The signed-in User, as the app shows them, with the URL of their Profile
 * picture (`null` for none), their Let others find me by name, and their Role
 * (`null` for none) to derive their Permissions with `permissionsOf`.
 */
export const User = Schema.Struct({
  displayName: Schema.String,
  email: Schema.String,
  findableByName: Schema.Boolean,
  handle: Schema.String,
  id: Schema.String,
  pictureUrl: PictureUrl,
  role: Schema.NullOr(Role),
});

/** The User of the request's Session, given to every handler behind `Authenticated`. */
export class CurrentUser extends Context.Service<
  CurrentUser,
  typeof User.Type
>()("@zenvie/contracts/auth/CurrentUser") {}
