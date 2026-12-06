import { Auth } from "@yielded/auth";
import type { Redacted } from "effect";
import { Context, Effect, Layer, Option, Ref } from "effect";
import { SqlClient } from "effect/sql";

import type { User } from "@zenvie/contracts/auth/current-user";
import type { DataExport } from "@zenvie/contracts/auth/data-export";
import {
  DEV_USER_PASSWORD,
  DevSignInUnavailable,
} from "@zenvie/contracts/auth/dev-sign-in";
import { EmailAlreadyUsed } from "@zenvie/contracts/auth/email-already-used";
import { SignInRefused } from "@zenvie/contracts/auth/sign-in";
import type { SignInInput } from "@zenvie/contracts/auth/sign-in";
import { SignedUpUser } from "@zenvie/contracts/auth/sign-up";
import type { SignUpInput } from "@zenvie/contracts/auth/sign-up";
import { WrongPassword } from "@zenvie/contracts/auth/wrong-password";
import { HandleAlreadyUsed } from "@zenvie/contracts/users/handle";
import type { Locale } from "@zenvie/i18n/runtime";

import { AppUrl, DevTools } from "#/env.ts";
import { AppAuth } from "#/modules/auth/lib/auth.ts";
import { makeDataExportQueries } from "#/modules/auth/lib/data-export.ts";
import { makeUserQueries } from "#/modules/auth/lib/queries.ts";
import { isReservedHandle } from "#/modules/auth/lib/reserved-handles.ts";
import { inTransaction } from "#/modules/database/index.ts";
import { Emails, welcomeEmail } from "#/modules/emails/index.ts";
import { Notifications } from "#/modules/notifications/index.ts";

type Queries = Effect.Success<typeof makeUserQueries>;

interface DeleteDeps {
  readonly queries: Queries;
  readonly notifications: Notifications["Service"];
  readonly sql: SqlClient.SqlClient;
}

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

// A reserved Handle is refused as a used one, so it is not told apart.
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

  // A failed registration: the email or the Handle was taken in between
  // (a unique key refused the User), or it is a defect.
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

  // yielded accepted without creating the User: another one holds the
  // email.
  const user = yield* queries
    .userWithId(id)
    .pipe(Effect.flatMap(Effect.fromOption(() => EmailAlreadyUsed.make({}))));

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

  // A failed update: another User holds the Handle, or took it in between
  // (the unique key refused it), or it is a defect. The caller's own Handle
  // updates to itself.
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

// A Handle may start with its `@`; an email has its `@` further on.
const emailOf = (queries: Queries, login: string) =>
  login.slice(1).includes("@")
    ? Effect.succeed(login)
    : queries.userWithHandle(login.replace(/^@/u, "")).pipe(
        Effect.flatMap(Effect.fromOption(() => SignInRefused.make({}))),
        Effect.map((user) => user.email)
      );

// Every refusal is the same SignInRefused, so Sign-in never tells which
// emails or Handles exist.
const signIn = Effect.fn("Users.signIn")(function* signIn(
  queries: Queries,
  auth: AuthClient,
  input: typeof SignInInput.Type
) {
  const email = yield* emailOf(queries, input.login);

  // Any other failure is the server's, not a wrong password.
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

/**
 * Revokes the Session `credential` names, outside the request's own: no
 * credential command reaches the response.
 */
const revokeSession = (
  auth: AuthClient,
  request: Auth.AuthRequest["Service"],
  credential: Redacted.Redacted
) =>
  auth.signOut.pipe(
    Effect.provideService(Auth.AuthRequest, {
      ...request,
      credentialCommandSink: () => Effect.void,
      credentials: { session: credential },
    }),
    Effect.orDie
  );

// yielded has no password-only check, so this signs in and revokes the new
// Session at once, in a finalizer so an aborted request still revokes it.
const confirmPassword = Effect.fn("Users.confirmPassword")(
  function* confirmPassword(
    auth: AuthClient,
    user: Pick<typeof User.Type, "email">,
    password: string
  ) {
    const request = yield* Auth.AuthRequest;
    const issued = yield* Ref.make<readonly Redacted.Redacted[]>([]);

    yield* auth.signIn({ email: user.email, password }).pipe(
      Effect.provideService(Auth.AuthRequest, {
        ...request,
        credentialCommandSink: (commands) =>
          Ref.update(issued, (credentials) => [
            ...credentials,
            ...commands.flatMap((command) =>
              command._tag === "Issue" && command.slot === "session"
                ? [command.credential]
                : []
            ),
          ]),
        credentials: {},
      }),
      Effect.catch((error) =>
        error._tag === "PasswordRejected"
          ? Effect.fail(WrongPassword.make({}))
          : Effect.die(error)
      ),
      Effect.ensuring(
        Ref.get(issued).pipe(
          Effect.flatMap((credentials) =>
            Effect.forEach(
              credentials,
              (credential) => revokeSession(auth, request, credential),
              { discard: true }
            )
          )
        )
      )
    );
  }
);

// Before the delete takes their Reservations, each Friend holding one on the
// User's Wishlists learns the User left, once, by the display name the User
// had: their Handle is free again. Sign-out runs last, on the Session of the
// request, already gone with the User: it clears the cookie.
const deleteMe = Effect.fn("Users.deleteMe")(function* deleteMe(
  { notifications, queries, sql }: DeleteDeps,
  auth: AuthClient,
  user: Pick<typeof User.Type, "displayName" | "email" | "id">,
  password: string
) {
  yield* confirmPassword(auth, user, password);

  yield* queries.reserversOf(user.id).pipe(
    Effect.flatMap(
      Effect.forEach(
        (userId) =>
          notifications.leave({
            causedBy: user.id,
            details: { friendName: user.displayName },
            kind: "friend-left",
            subjectId: user.id,
            userId,
          }),
        { discard: true }
      )
    ),
    Effect.andThen(queries.deleteUser(user.id)),
    inTransaction(sql)
  );

  yield* auth.signOut.pipe(Effect.orDie);
});

// Refused outside development; a failed sign-in means the User was not
// seeded, or their password changed.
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

/**
 * yielded registers without saying whether the email was free, so Sign-up
 * checks email and Handle first and looks the User up by id after; the unique
 * keys are the backstop of a race. A reserved Handle is refused as a used one.
 */
export class Users extends Context.Service<
  Users,
  {
    readonly signUp: (
      input: typeof SignUpInput.Type,
      language: Locale
    ) => Effect.Effect<
      SignedUpUser,
      typeof EmailAlreadyUsed.Type | typeof HandleAlreadyUsed.Type,
      Auth.AuthRequest
    >;
    readonly signIn: (
      input: typeof SignInInput.Type
    ) => Effect.Effect<void, typeof SignInRefused.Type, Auth.AuthRequest>;
    readonly deleteMe: (
      user: Pick<typeof User.Type, "displayName" | "email" | "id">,
      password: string
    ) => Effect.Effect<void, typeof WrongPassword.Type, Auth.AuthRequest>;
    readonly exportMyData: (
      user: Pick<typeof User.Type, "email" | "id">,
      password: string
    ) => Effect.Effect<
      typeof DataExport.Type,
      typeof WrongPassword.Type,
      Auth.AuthRequest
    >;
    readonly devSignIn: (
      email: string
    ) => Effect.Effect<
      void,
      typeof DevSignInUnavailable.Type,
      Auth.AuthRequest
    >;
    readonly changeDisplayName: (
      id: string,
      displayName: string
    ) => Effect.Effect<typeof User.Type>;
    readonly changeHandle: (
      id: string,
      handle: string
    ) => Effect.Effect<typeof User.Type, typeof HandleAlreadyUsed.Type>;
  }
>()("@zenvie/server/auth/Users") {
  static readonly layer = Layer.effect(
    Users,
    Effect.gen(function* layer() {
      const queries = yield* makeUserQueries;
      const auth = yield* AppAuth;
      const devTools = yield* DevTools;
      const sql = yield* SqlClient.SqlClient;
      const dataExport = yield* makeDataExportQueries;

      const emails = yield* Emails;
      const notifications = yield* Notifications;
      const appUrl = yield* AppUrl;

      return Users.of({
        // The Session's claims keep the old name; nothing reads it, since
        // `Authenticated` reads the User from the database.
        changeDisplayName: (id, displayName) =>
          queries
            .setDisplayName(id, displayName)
            .pipe(Effect.withSpan("Users.changeDisplayName")),
        changeHandle: (id, handle) => changeHandle(queries, id, handle),
        deleteMe: (user, password) =>
          deleteMe({ notifications, queries, sql }, auth, user, password),
        devSignIn: (email) => devSignIn(auth, devTools, email),
        exportMyData: (user, password) =>
          confirmPassword(auth, user, password).pipe(
            Effect.andThen(dataExport.dataExportOf(user.id)),
            Effect.withSpan("Users.exportMyData")
          ),
        signIn: (input) => signIn(queries, auth, input),
        signUp: (input, language) =>
          signUp(queries, auth, input).pipe(
            // The User exists by now: a failed or slow send is logged, and the
            // Sign-up stands.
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
      });
    })
  ).pipe(Layer.provide(Notifications.layer));
}
