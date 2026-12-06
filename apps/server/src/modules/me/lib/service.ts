import { Context, Effect, Layer } from "effect";
import { SqlClient } from "effect/sql";

import type { User } from "@zenvie/contracts/auth/current-user";

import { Accounts } from "#/modules/auth/index.ts";
import { inTransaction } from "#/modules/database/index.ts";
import { makeMeQueries } from "#/modules/me/lib/queries.ts";
import { Notifications } from "#/modules/notifications/index.ts";

type Queries = Effect.Success<typeof makeMeQueries>;

interface DeleteDeps {
  readonly accounts: Accounts["Service"];
  readonly notifications: Notifications["Service"];
  readonly queries: Queries;
  readonly sql: SqlClient.SqlClient;
}

// Before the delete takes their Reservations, each Friend holding one on the
// User's Wishlists learns the User left, once, by the display name the User
// had: their Handle is free again. Sign-out runs last, on the Session of the
// request, already gone with the User: it clears the cookie.
const deleteMe = Effect.fn("Me.deleteMe")(function* deleteMe(
  { accounts, notifications, queries, sql }: DeleteDeps,
  user: Pick<typeof User.Type, "displayName" | "email" | "id">,
  password: string
) {
  yield* accounts.confirmPassword(user, password);

  yield* Effect.gen(function* leaveAndDelete() {
    for (const userId of yield* queries.reserversOf(user.id)) {
      yield* notifications.leave({
        causedBy: user.id,
        details: { friendName: user.displayName },
        kind: "friend-left",
        subjectId: user.id,
        userId,
      });
    }

    yield* accounts.deleteUser(user.id);
  }).pipe(inTransaction(sql));

  yield* accounts.signOut;
});

const makeMe = Effect.gen(function* makeMe() {
  const accounts = yield* Accounts;
  const notifications = yield* Notifications;
  const queries = yield* makeMeQueries;
  const sql = yield* SqlClient.SqlClient;

  return {
    deleteMe: (
      user: Pick<typeof User.Type, "displayName" | "email" | "id">,
      password: string
    ) => deleteMe({ accounts, notifications, queries, sql }, user, password),
    exportMyData: (
      user: Pick<typeof User.Type, "email" | "id">,
      password: string
    ) =>
      accounts
        .confirmPassword(user, password)
        .pipe(
          Effect.andThen(queries.dataExportOf(user.id)),
          Effect.withSpan("Me.exportMyData")
        ),
  };
});

/** The signed-in User's Data export and deleting them, password first. */
export class Me extends Context.Service<Me>()("@zenvie/server/me/Me", {
  make: makeMe,
}) {
  static readonly layer = Layer.effect(Me, makeMe).pipe(
    Layer.provide([Accounts.layer, Notifications.layer])
  );
}
