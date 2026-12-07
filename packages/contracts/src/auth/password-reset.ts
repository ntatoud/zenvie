import { Schema } from "effect";

import { Email } from "#/auth/sign-up.ts";

/** At most this many Reset emails go to one email in `PASSWORD_RESET_WINDOW_HOURS`. */
export const PASSWORD_RESET_EMAIL_LIMIT = 5;

/** At most this many Password reset requests come from one network in the window. */
export const PASSWORD_RESET_NETWORK_LIMIT = 20;

export const PASSWORD_RESET_WINDOW_HOURS = 1;

// A plain struct, not a class: a client sends it as an object literal.
export const PasswordResetRequest = Schema.Struct({ email: Email });
