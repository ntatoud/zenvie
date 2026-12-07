import { Schema } from "effect";

export const ForgotPasswordSearch = Schema.Struct({
  email: Schema.optionalKey(Schema.String),
});
