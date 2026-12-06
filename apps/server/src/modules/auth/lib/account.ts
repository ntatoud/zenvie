import { Auth } from "@yielded/auth";
import type { Redacted } from "effect";
import { Context, Effect, Layer, Ref } from "effect";

import type { User } from "@zenvie/contracts/auth/current-user";
import type {
  ExportedSession,
  ExportedUser,
} from "@zenvie/contracts/auth/data-export";
import { WrongPassword } from "@zenvie/contracts/auth/wrong-password";

import { makeAccountQueries } from "#/modules/auth/lib/account-queries.ts";
import { AppAuth } from "#/modules/auth/lib/auth.ts";
import { makeUserQueries } from "#/modules/auth/lib/queries.ts";

type AuthClient = Effect.Success<typeof AppAuth>;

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
const confirmPassword = Effect.fn("Accounts.confirmPassword")(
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

/**
 * What the `me` module needs of a User's account, which yielded and the
 * `users` table keep: their password, details and Sessions, deleting their
 * row, and signing them out.
 */
export class Accounts extends Context.Service<
  Accounts,
  {
    readonly confirmPassword: (
      user: Pick<typeof User.Type, "email">,
      password: string
    ) => Effect.Effect<void, typeof WrongPassword.Type, Auth.AuthRequest>;
    readonly detailsOf: (id: string) => Effect.Effect<typeof ExportedUser.Type>;
    readonly sessionsOf: (
      id: string
    ) => Effect.Effect<readonly (typeof ExportedSession.Type)[]>;
    /** Deletes the User row, and every row that references it. */
    readonly deleteUser: (id: string) => Effect.Effect<void>;
    readonly signOut: Effect.Effect<void, never, Auth.AuthRequest>;
  }
>()("@zenvie/server/auth/Accounts") {
  static readonly layer = Layer.effect(
    Accounts,
    Effect.gen(function* layer() {
      const auth = yield* AppAuth;
      const users = yield* makeUserQueries;
      const accounts = yield* makeAccountQueries;

      return Accounts.of({
        confirmPassword: (user, password) =>
          confirmPassword(auth, user, password),
        deleteUser: users.deleteUser,
        detailsOf: accounts.detailsOf,
        sessionsOf: accounts.sessionsOf,
        signOut: auth.signOut.pipe(Effect.orDie),
      });
    })
  );
}
