import { Schema } from "effect";

/** A User as another User's row shows them: before the URL of their Profile picture is built. */
export const UserRow = Schema.Struct({
  displayName: Schema.String,
  handle: Schema.String,
  id: Schema.String,
  pictureHash: Schema.NullOr(Schema.String),
});
