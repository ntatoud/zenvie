import { Schema } from "effect";

import { Email } from "#/auth/sign-up.ts";

/**
 * The password of every User `pnpm db:seed` creates. Not a secret: those Users
 * exist only in development and Deploy Previews (ADR 0006). The web app fills
 * it into a password confirmation there.
 */
export const DEV_USER_PASSWORD = "zenvie-dev-password";

export const DEV_USERS = [
  {
    displayName: "User",
    email: "user@zenvie.dev",
    handle: "user",
    role: null,
  },
  {
    displayName: "Friend",
    email: "friend@zenvie.dev",
    handle: "friend",
    role: null,
  },
  {
    displayName: "Admin",
    email: "admin@zenvie.dev",
    handle: "admin",
    role: "admin",
  },
  {
    displayName: "Alice Martin",
    email: "alice@zenvie.dev",
    handle: "alice",
    role: null,
  },
  {
    displayName: "Bastien Roux",
    email: "bastien@zenvie.dev",
    handle: "bastien",
    role: null,
  },
  {
    displayName: "Chloé Petit",
    email: "chloe@zenvie.dev",
    handle: "chloe",
    role: null,
  },
  {
    displayName: "David Moreau",
    email: "david@zenvie.dev",
    handle: "david",
    role: null,
  },
  {
    displayName: "Emma Laurent",
    email: "emma@zenvie.dev",
    handle: "emma",
    role: null,
  },
  {
    displayName: "Félix Girard",
    email: "felix@zenvie.dev",
    handle: "felix",
    role: null,
  },
  {
    displayName: "Gabrielle Fontaine",
    email: "gabrielle@zenvie.dev",
    handle: "gabrielle",
    role: null,
  },
  {
    displayName: "Hugo Lambert",
    email: "hugo@zenvie.dev",
    handle: "hugo",
    role: null,
  },
] as const;

export const DevSignInInput = Schema.Struct({ email: Email });

/**
 * Dev sign-in refused: the server is not in development, or no seeded User
 * has this email (run `pnpm db:seed`).
 */
export const DevSignInUnavailable = Schema.TaggedStruct(
  "DevSignInUnavailable",
  {}
);
