import { Schema } from "effect";

export const UserListItem = Schema.Struct({
  displayName: Schema.String,
  email: Schema.String,
  handle: Schema.String,
  id: Schema.String,
});
