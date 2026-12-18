import { Auth, Operations } from "@yielded/auth";
import { Effect, Layer, Option } from "effect";

import {
  DEV_USER_PASSWORD,
  DEV_USERS,
} from "@zenvie/contracts/auth/dev-sign-in";

import { AppAuth } from "#/modules/auth/lib/auth.ts";
import { ScriptAuthLive } from "#/modules/auth/lib/live.ts";
import { makeUserQueries } from "#/modules/auth/lib/queries.ts";
import { PlaceholderFiles } from "#/modules/files/index.ts";

const localRequest = Auth.AuthRequest.of({
  credentialCommandSink: () => Effect.void,
  credentials: {},
  invocation: Operations.guest,
});

export const seedDevUsers = Effect.gen(function* seedDevUsers() {
  const queries = yield* makeUserQueries;
  const auth = yield* AppAuth;

  for (const { displayName, email, handle, role } of DEV_USERS) {
    if (Option.isSome(yield* queries.userWithEmail(email))) {
      yield* Effect.logInfo(`Kept ${email}: it already exists`);
      continue;
    }

    const id = yield* queries.newUserId;

    yield* auth
      .register({
        email,
        newPassword: DEV_USER_PASSWORD,
        registration: { displayName, handle, id },
        requestId: id,
      })
      .pipe(
        Effect.provideService(Auth.AuthRequest, localRequest),
        Effect.orDie
      );

    yield* queries.verifyEmail(id);

    yield* queries.setRole(id, role);

    yield* Effect.logInfo(`Created ${email}`);
  }
}).pipe(
  Effect.provide(ScriptAuthLive.pipe(Layer.provideMerge(PlaceholderFiles)))
);
