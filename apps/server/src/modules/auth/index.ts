import { Effect, Layer } from "effect";

import { Api } from "@zenvie/contracts/api";
import { SESSION_GROUP } from "@zenvie/contracts/auth/auth";

import { AppAuthHandlers } from "#/modules/auth/lib/handlers.ts";
import { AuthHttp } from "#/modules/auth/lib/http.ts";
import { AuthLive } from "#/modules/auth/lib/live.ts";
import { Users } from "#/modules/auth/lib/service.ts";
import { FeatureFlags } from "#/modules/feature-flags/index.ts";

export { seedDevUsers } from "#/modules/auth/lib/seed.ts";

export { Users } from "#/modules/auth/lib/service.ts";

export { Accounts } from "#/modules/auth/lib/account.ts";

export { ResetAnswerFloor } from "#/modules/auth/lib/password-reset.ts";

export const AuthModule = Layer.unwrap(
  AuthHttp.pipe(
    Effect.map((http) =>
      Layer.mergeAll(
        http.handlers(Api, { name: SESSION_GROUP }),
        AppAuthHandlers.pipe(Layer.provide([Users.layer, FeatureFlags.layer]))
      )
    )
  )
);

export { AuthenticatedLive } from "#/modules/auth/lib/authenticated.ts";

/**
 * Puts yielded's request boundary around `routes`: it reads the Session
 * cookie, checks Origin and the CSRF header, and sets cookies. Gives every
 * handler the Auth service.
 */
export const withAuth = <A, E, R>(routes: Layer.Layer<A, E, R>) =>
  Layer.unwrap(
    AuthHttp.pipe(
      Effect.map((http) =>
        routes.pipe(http.middleware, Layer.provide(AuthLive))
      )
    )
  );
