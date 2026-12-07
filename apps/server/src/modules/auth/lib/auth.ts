import { Auth, Password, Sessions } from "@yielded/auth";
import { Schema } from "effect";

import { AuthApi } from "@zenvie/contracts/auth/auth";
import {
  PASSWORD_RESET_EMAIL_LIMIT,
  PASSWORD_RESET_WINDOW_HOURS,
} from "@zenvie/contracts/auth/password-reset";

const HOUR_MILLIS = 3_600_000;

const FIVE_MINUTES_MILLIS = 300_000;

/**
 * Where yielded points the link of a Reset email. It is fixed here, before
 * the environment is read, so it cannot be `AppUrl`: the Reset email's
 * renderer moves the link's proof onto `AppUrl` (`reset-email.ts`).
 */
const RESET_LINK_PLACEHOLDER = "https://reset.zenvie.invalid/";

/**
 * A link works once, for an hour; a newer one or a password change ends it.
 * No cooldown: our limits, in the database (`password-reset.ts`), hold the
 * counts; yielded's buckets, in each instance's memory, only back them up.
 */
const RESET_POLICY = {
  abuse: {
    actionAttempts: { limit: 1000, windowMillis: FIVE_MINUTES_MILLIS },
    actionIssues: { limit: 1000, windowMillis: HOUR_MILLIS },
    attempts: { limit: 10, windowMillis: FIVE_MINUTES_MILLIS },
    issues: {
      limit: PASSWORD_RESET_EMAIL_LIMIT,
      windowMillis: PASSWORD_RESET_WINDOW_HOURS * HOUR_MILLIS,
    },
    resendCooldownMillis: 0,
    subjectAttempts: { limit: 10, windowMillis: FIVE_MINUTES_MILLIS },
    subjectIssues: {
      limit: PASSWORD_RESET_EMAIL_LIMIT,
      windowMillis: PASSWORD_RESET_WINDOW_HOURS * HOUR_MILLIS,
    },
  },
  lifetimeMillis: HOUR_MILLIS,
  maximumFailedAttempts: 5,
};

const Registration = Schema.Struct({
  displayName: Schema.String,
  handle: Schema.String,
  id: Schema.String,
});

/**
 * yielded bound to our contract: email and password, Sessions stored in
 * Postgres with yielded's default lifetimes (30 days at most, 7 idle).
 */
export const AppAuth = Auth.make(AuthApi, {
  defaultStrategy: "password",
  sessions: Sessions.stateful(),
  strategies: {
    password: Password.make({
      registration: Registration,
      reset: Password.resetLink({
        policy: RESET_POLICY,
        url: RESET_LINK_PLACEHOLDER,
      }),
    }),
  },
});

export const signInRequirement = Sessions.AuthenticationRequirement.make({
  alternatives: [
    {
      factors: ["knowledge"],
      minimumCredentials: 1,
      phishingResistant: false,
      userVerified: false,
    },
  ],
  maximumAgeMillis: 300_000,
});
