import { Schema } from "effect";

import { Email } from "#/auth/sign-up.ts";

export const PASSWORD_RESET_EMAIL_LIMIT = 5;

export const PASSWORD_RESET_NETWORK_LIMIT = 20;

export const PASSWORD_RESET_WINDOW_HOURS = 1;

export const PasswordResetRequest = Schema.Struct({ email: Email });
