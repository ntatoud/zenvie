import { Context, Effect, Layer, Option } from "effect";

import {
  DEV_USER_PASSWORD,
  DevSignInUnavailable,
} from "@zenvie/contracts/auth/dev-sign-in";
import { EmailAlreadyUsed } from "@zenvie/contracts/auth/email-already-used";
import { SignInRefused } from "@zenvie/contracts/auth/sign-in";
import type { SignInInput } from "@zenvie/contracts/auth/sign-in";
import { SignedUpUser } from "@zenvie/contracts/auth/sign-up";
import type { SignUpInput } from "@zenvie/contracts/auth/sign-up";
import { HandleAlreadyUsed } from "@zenvie/contracts/users/handle";
import type { Locale } from "@zenvie/i18n/runtime";

import { AppUrl, DevTools } from "#/env.ts";
import { AppAuth } from "#/modules/auth/lib/auth.ts";
import { makePasswordResets } from "#/modules/auth/lib/password-reset.ts";
import type { ResetRequest } from "#/modules/auth/lib/password-reset.ts";
import { makeUserQueries } from "#/modules/auth/lib/queries.ts";
import { isReservedHandle } from "#/modules/auth/lib/reserved-handles.ts";
import { Emails, welcomeEmail } from "#/modules/emails/index.ts";

type Queries = Effect.Success<typeof makeUserQueries>;

type AuthClient = Effect.Success<typeof AppAuth>;

const refuseUsedEmail = (queries: Queries, email: string) =>
  queries
    .userWithEmail(email)
    .pipe(
      Effect.flatMap((user) =>
        Option.isSome(user)
          ? Effect.fail(EmailAlreadyUsed.make({}))
          : Effect.void
      )
    );

const refuseUsedHandle = (queries: Queries, handle: string) =>
  queries
    .userWithHandle(handle)
    .pipe(
      Effect.flatMap((user) =>
        isReservedHandle(handle) || Option.isSome(user)
          ? Effect.fail(HandleAlreadyUsed.make({}))
          : Effect.void
      )
    );

const refuseUsed = (queries: Queries, input: typeof SignUpInput.Type) =>
  refuseUsedEmail(queries, input.email).pipe(
    Effect.andThen(refuseUsedHandle(queries, input.handle))
  );

const signUp = Effect.fn("Users.signUp")(function* signUp(
  queries: Queries,
  auth: AuthClient,
  input: typeof SignUpInput.Type
) {
  yield* refuseUsed(queries, input);

  const id = yield* queries.newUserId;

  yield* auth
    .register({
      email: input.email,
      newPassword: input.password,
      registration: {
        displayName: input.displayName,
        handle: input.handle,
        id,
      },
      requestId: id,
    })
    .pipe(
      Effect.catchCause((cause) =>
        refuseUsed(queries, input).pipe(Effect.andThen(Effect.die(cause)))
      )
    );

  const user = yield* queries
    .userWithId(id)
    .pipe(Effect.flatMap(Effect.fromOption(() => EmailAlreadyUsed.make({}))));

  yield* queries.verifyEmail(id);

  yield* auth
    .signIn({ email: input.email, password: input.password })
    .pipe(Effect.orDie);

  return SignedUpUser.make(user);
});

const changeHandle = Effect.fn("Users.changeHandle")(function* changeHandle(
  queries: Queries,
  id: string,
  handle: string
) {
  if (isReservedHandle(handle)) {
    return yield* Effect.fail(HandleAlreadyUsed.make({}));
  }

  return yield* queries
    .setHandle(id, handle)
    .pipe(
      Effect.catchCause((cause) =>
        refuseUsedHandle(queries, handle).pipe(
          Effect.andThen(Effect.die(cause))
        )
      )
    );
});

const emailOf = (queries: Queries, login: string) =>
  login.slice(1).includes("@")
    ? Effect.succeed(login)
    : queries.userWithHandle(login.replace(/^@/u, "")).pipe(
        Effect.flatMap(Effect.fromOption(() => SignInRefused.make({}))),
        Effect.map((user) => user.email)
      );

const signIn = Effect.fn("Users.signIn")(function* signIn(
  queries: Queries,
  auth: AuthClient,
  input: typeof SignInInput.Type
) {
  const email = yield* emailOf(queries, input.login);

  yield* auth
    .signIn({ email, password: input.password })
    .pipe(
      Effect.catch((error) =>
        error._tag === "PasswordRejected"
          ? Effect.fail(SignInRefused.make({}))
          : Effect.die(error)
      )
    );
});

const devSignIn = Effect.fn("Users.devSignIn")(function* devSignIn(
  auth: AuthClient,
  devTools: boolean,
  email: string
) {
  if (!devTools) {
    return yield* Effect.fail(DevSignInUnavailable.make({}));
  }

  return yield* auth.signIn({ email, password: DEV_USER_PASSWORD }).pipe(
    Effect.asVoid,
    Effect.mapError(() => DevSignInUnavailable.make({}))
  );
});

const makeUsers = Effect.gen(function* makeUsers() {
  const queries = yield* makeUserQueries;
  const auth = yield* AppAuth;
  const devTools = yield* DevTools;
  const requestPasswordReset = yield* makePasswordResets;

  const emails = yield* Emails;
  const appUrl = yield* AppUrl;

  return {
    changeDisplayName: (id: string, displayName: string) =>
      queries
        .setDisplayName(id, displayName)
        .pipe(Effect.withSpan("Users.changeDisplayName")),
    changeFindableByName: (id: string, findableByName: boolean) =>
      queries
        .setFindableByName(id, findableByName)
        .pipe(Effect.withSpan("Users.changeFindableByName")),
    changeHandle: (id: string, handle: string) =>
      changeHandle(queries, id, handle),
    devSignIn: (email: string) => devSignIn(auth, devTools, email),
    requestPasswordReset: (request: ResetRequest) =>
      requestPasswordReset({ ...request, auth }),
    signIn: (input: typeof SignInInput.Type) => signIn(queries, auth, input),
    signUp: (input: typeof SignUpInput.Type, language: Locale) =>
      signUp(queries, auth, input).pipe(
        Effect.tap((user) =>
          welcomeEmail(user, appUrl, language).pipe(
            Effect.flatMap(emails.send),
            Effect.ignore({
              log: "Warn",
              message: "Welcome email not sent",
            })
          )
        )
      ),
  };
});

/**
 * yielded registers without saying whether the email was free, so Sign-up
 * checks email and Handle first and looks the User up by id after; the unique
 * keys are the backstop of a race. A reserved Handle is refused as a used one.
 */
export class Users extends Context.Service<Users>()(
  "@zenvie/server/auth/Users",
  {
    make: makeUsers,
  }
) {
  static readonly layer = Layer.effect(Users, makeUsers);
}
