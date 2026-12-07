import { Schema } from "effect";

import { RedirectSearch } from "#/modules/auth/redirect.ts";

/**
 * The search params of `/forgot-password`: the email typed on Sign-in, to
 * start from, and where to land once signed in, kept for the way back.
 */
export const ForgotPasswordSearch = Schema.Struct({
  ...RedirectSearch.fields,
  email: Schema.optionalKey(Schema.String),
});
