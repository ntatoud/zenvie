import { Context, Effect, Layer } from "effect";
import { SqlClient } from "effect/sql";

import type { User } from "@zenvie/contracts/auth/current-user";

import { Accounts } from "#/modules/auth/index.ts";
import { inTransaction } from "#/modules/database/index.ts";
import { makeMeQueries } from "#/modules/me/lib/queries.ts";
import { Notifications } from "#/modules/notifications/index.ts";
import { ProfilePictures } from "#/modules/profile-pictures/index.ts";
import { tellEndedContributions } from "#/modules/reservations/index.ts";
import { WishPictures } from "#/modules/wish-pictures/index.ts";

type Queries = Effect.Success<typeof makeMeQueries>;

interface DeleteDeps {
  readonly accounts: Accounts["Service"];
  readonly notifications: Notifications["Service"];
  readonly pictures: ProfilePictures["Service"];
  readonly queries: Queries;
  readonly sql: SqlClient.SqlClient;
  readonly wishPictures: WishPictures["Service"];
}

const deleteMe = Effect.fn("Me.deleteMe")(function* deleteMe(
  { accounts, notifications, pictures, queries, sql, wishPictures }: DeleteDeps,
  user: Pick<typeof User.Type, "displayName" | "email" | "id">,
  password: string
) {
  yield* accounts.confirmPassword(user, password);

  const leaveAndDelete = Effect.gen(function* leaveAndDelete() {
    const reservers = yield* queries.reserversOf(user.id);
    const contributors = yield* queries.contributorsOf(user.id);

    for (const userId of reservers) {
      yield* notifications.leave({
        causedBy: user.id,
        details: { friendName: user.displayName },
        kind: "friend-left",
        subjectId: user.id,
        userId,
      });
    }

    const told = new Set(reservers);

    for (const userId of contributors.filter((id) => !told.has(id))) {
      yield* notifications.leave({
        causedBy: user.id,
        details: { contributed: true, friendName: user.displayName },
        kind: "friend-left",
        subjectId: user.id,
        userId,
      });
    }

    const ended = yield* queries.endedWithReserver(user.id);

    const dropped = yield* wishPictures.dropOfUser(user.id);

    yield* accounts.deleteUser(user.id);
    yield* tellEndedContributions(notifications, user.id, ended);

    return dropped;
  }).pipe(inTransaction(sql));

  yield* pictures.deleteWithUser(
    user.id,
    leaveAndDelete.pipe(Effect.flatMap(wishPictures.deleteAll))
  );

  yield* accounts.signOut;
});

const makeMe = Effect.gen(function* makeMe() {
  const accounts = yield* Accounts;
  const notifications = yield* Notifications;
  const pictures = yield* ProfilePictures;
  const queries = yield* makeMeQueries;
  const sql = yield* SqlClient.SqlClient;
  const wishPictures = yield* WishPictures;

  return {
    deleteMe: (
      user: Pick<typeof User.Type, "displayName" | "email" | "id">,
      password: string
    ) =>
      deleteMe(
        { accounts, notifications, pictures, queries, sql, wishPictures },
        user,
        password
      ),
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

export class Me extends Context.Service<Me>()("@zenvie/server/me/Me", {
  make: makeMe,
}) {
  static readonly layer = Layer.effect(Me, makeMe).pipe(
    Layer.provide([
      Accounts.layer,
      Notifications.layer,
      ProfilePictures.layer,
      WishPictures.layer,
    ])
  );
}
