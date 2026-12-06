import { Context, Effect, Layer, Schema } from "effect";
import { SqlSchema } from "effect/sql";

import { UserListItem } from "@zenvie/contracts/users/user-list-item";
import { executor } from "@zenvie/effect-kysely/kysely";

import { db } from "#/modules/database/index.ts";

const makeUsers = Effect.gen(function* makeUsers() {
  const execute = yield* executor;

  const all = SqlSchema.findAll({
    Request: Schema.Void,
    Result: UserListItem,
    execute: () =>
      execute(
        db
          .selectFrom("users")
          .select(["id", "displayName", "email", "handle"])
          .orderBy("createdAt")
          .orderBy("id")
      ),
  });

  return {
    list: all(undefined).pipe(Effect.orDie, Effect.withSpan("Users.list")),
  };
});

// A SqlError, or a row that does not decode, is a defect: the endpoint
// declares no error for it, so it answers 500.
export class Users extends Context.Service<Users>()(
  "@zenvie/server/users/Users",
  {
    make: makeUsers,
  }
) {
  static readonly layer = Layer.effect(Users, makeUsers);
}
