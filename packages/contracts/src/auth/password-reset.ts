import { Schema } from "effect";

import { Email } from "#/auth/sign-up.ts";

export const PASSWORD_RESET_EMAIL_LIMIT = 5;

// A network can be many people behind one address: looser than per email.
export const PASSWORD_RESET_NETWORK_LIMIT = 20;

export const PASSWORD_RESET_WINDOW_HOURS = 1;

// A plain struct, not a class: a client sends it as an object literal.
export const PasswordResetRequest = Schema.Struct({ email: Email });
