import { Effect } from "effect";
import { HttpServerRequest } from "effect/http";
import { HttpApiBuilder } from "effect/http-api";

import { Api } from "@zenvie/contracts/api";

import { requestNetwork } from "#/modules/auth/lib/password-reset.ts";
import { Users } from "#/modules/auth/lib/service.ts";
import { requestLanguage } from "#/modules/emails/index.ts";
import { FeatureFlags } from "#/modules/feature-flags/index.ts";

export const AppAuthHandlers = HttpApiBuilder.group(
  Api,
  "auth",
  Effect.fn(function* AppAuthHandlers(handlers) {
    const users = yield* Users;
    const flags = yield* FeatureFlags;

    return handlers.handleAll({
      devSignIn: ({ payload }) => users.devSignIn(payload.email),
      requestPasswordReset: ({ payload }) =>
        flags.requireOn("password-reset").pipe(
          Effect.andThen(HttpServerRequest.HttpServerRequest),
          Effect.flatMap((request) =>
            users.requestPasswordReset({
              email: payload.email,
              language: requestLanguage(request),
              network: requestNetwork(request),
            })
          )
        ),
      signIn: ({ payload }) => users.signIn(payload),
      signUp: ({ payload }) =>
        HttpServerRequest.HttpServerRequest.pipe(
          Effect.flatMap((request) =>
            users.signUp(payload, requestLanguage(request))
          )
        ),
    });
  })
);
