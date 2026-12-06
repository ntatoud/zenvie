import {
  make as makeAuthContract,
  passwordSignIn,
} from "@yielded/auth/AuthContract";
import { Schema } from "effect";

export const SessionClaims = Schema.Struct({
  displayName: Schema.String,
});

export const SESSION_GROUP = "session" as const;

/**
 * yielded's auth contract under `/api/auth`: `getSession`, `requireSession`,
 * `signOut` and `renewSession`, and `signIn`, its password Sign-in. Sign-up is
 * ours (`#/auth/api.ts`): yielded has no browser action for it.
 */
export const AuthApi = makeAuthContract("wishlist/auth", {
  actions: (sessions) => ({
    signIn: passwordSignIn(sessions),
  }),
  basePath: "/api/auth",
  claims: SessionClaims,
});
