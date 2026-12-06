import { Auth } from "@yielded/auth";
import { Context, Effect, Layer, Option } from "effect";

import {
  Authenticated,
  Forbidden,
  SignedOut,
} from "@zenvie/contracts/auth/authenticated";
import { CurrentUser } from "@zenvie/contracts/auth/current-user";
import {
  permissionsOf,
  RequiredPermission,
} from "@zenvie/contracts/auth/permissions";

import { AppAuth } from "#/modules/auth/lib/auth.ts";
import { makeUserQueries } from "#/modules/auth/lib/queries.ts";

export const AuthenticatedLive = Layer.effect(
  Authenticated,
  Effect.gen(function* AuthenticatedLive() {
    const auth = yield* AppAuth;
    const queries = yield* makeUserQueries;

    return Effect.fn("Authenticated")(function* authenticated(
      httpEffect,
      { endpoint }
    ) {
      const required = Context.getOption(
        endpoint.annotations,
        RequiredPermission
      );

      if (Option.isNone(required)) {
        return yield* Effect.die(
          new Error(
            `${endpoint.identifier} is behind Authenticated but declares no RequiredPermission.`
          )
        );
      }

      const request = yield* Effect.serviceOption(Auth.AuthRequest);

      if (Option.isNone(request)) {
        return yield* Effect.die(
          new Error(
            "Authenticated runs inside withAuth, which reads the Session."
          )
        );
      }

      const session = yield* auth
        .getSession()
        .pipe(
          Effect.provideService(Auth.AuthRequest, request.value),
          Effect.orDie
        );

      if (session === null) {
        return yield* Effect.fail(SignedOut.make({}));
      }

      // Gone or disabled since the Session began: as good as signed out.
      const user = yield* queries.signedInUser(session.subjectId);

      if (Option.isNone(user)) {
        return yield* Effect.fail(SignedOut.make({}));
      }

      if (!permissionsOf(user.value.role).has(required.value)) {
        return yield* Effect.fail(Forbidden.make({}));
      }

      return yield* Effect.provideService(httpEffect, CurrentUser, user.value);
    });
  })
);
