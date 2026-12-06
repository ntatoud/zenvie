import { Auth, Password, Sessions } from "@yielded/auth";
import { Schema } from "effect";

import { AuthApi } from "@zenvie/contracts/auth/auth";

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
      reset: Password.resetCode(),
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
