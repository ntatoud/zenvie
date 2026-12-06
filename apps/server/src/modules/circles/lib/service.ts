import { Context, Effect, Layer } from "effect";
import { SqlClient } from "effect/sql";

import {
  CircleLimitReached,
  CircleNotFound,
  MAX_CIRCLES,
} from "@zenvie/contracts/circles/circle";
import { FriendNotFound } from "@zenvie/contracts/friends/friend";

import { makeCircleQueries } from "#/modules/circles/lib/queries.ts";
import { inTransaction } from "#/modules/database/index.ts";
import { Friends } from "#/modules/friends/index.ts";

type Queries = Effect.Success<typeof makeCircleQueries>;

const found = Effect.fromOption(() => CircleNotFound.make({}));

/** Fails with `CircleNotFound` when `isOwned` answers false. */
const requireOwnedCircle = (isOwned: Effect.Effect<boolean>) =>
  isOwned.pipe(
    Effect.flatMap((owns) =>
      owns ? Effect.void : Effect.fail(CircleNotFound.make({}))
    )
  );

const friendsIn = Effect.fn("Circles.friends")(function* friendsIn(
  queries: Queries,
  friends: Friends["Service"],
  ownerId: string,
  id: string
) {
  yield* requireOwnedCircle(queries.ownsCircle({ id, ownerId }));

  const members = yield* queries.friendIdsIn(id);

  const all = yield* friends.list(ownerId);

  return all.filter((friend) => members.has(friend.id));
});

// Holds the Circle and the Friendship until the insert commits: a delete of
// either waits for it, then takes the new row with it.
const addFriend = Effect.fn("Circles.addFriend")(function* addFriend(
  queries: Queries,
  friends: Friends["Service"],
  ownerId: string,
  id: string,
  handle: string
) {
  yield* requireOwnedCircle(queries.holdCircle({ id, ownerId }));

  const friend = yield* friends.friend(ownerId, handle);

  if (!(yield* friends.holdFriendship(ownerId, friend.id))) {
    return yield* Effect.fail(FriendNotFound.make({}));
  }

  return yield* queries.insertMember({ circleId: id, friendId: friend.id });
});

const removeFriend = Effect.fn("Circles.removeFriend")(function* removeFriend(
  queries: Queries,
  friends: Friends["Service"],
  ownerId: string,
  id: string,
  handle: string
) {
  yield* requireOwnedCircle(queries.ownsCircle({ id, ownerId }));

  const friend = yield* friends.friend(ownerId, handle);

  yield* queries.deleteMember({ circleId: id, friendId: friend.id });
});

const makeCircles = Effect.gen(function* makeCircles() {
  const queries = yield* makeCircleQueries;
  const friends = yield* Friends;
  const sql = yield* SqlClient.SqlClient;

  // The lock on the Owner holds the limit when two creates race; the
  // unique key, the name.
  const create = Effect.fn("Circles.create")(function* create(
    ownerId: string,
    name: string
  ) {
    yield* queries.lockOwner(ownerId);

    if ((yield* queries.countOf(ownerId)) >= MAX_CIRCLES) {
      return yield* Effect.fail(CircleLimitReached.make({}));
    }

    return yield* queries.insert({ name, ownerId });
  }, inTransaction(sql));

  return {
    addFriend: (ownerId: string, id: string, handle: string) =>
      addFriend(queries, friends, ownerId, id, handle).pipe(inTransaction(sql)),
    create,
    delete: (ownerId: string, id: string) =>
      queries
        .remove({ id, ownerId })
        .pipe(
          Effect.flatMap(found),
          Effect.asVoid,
          Effect.withSpan("Circles.delete")
        ),
    friends: (ownerId: string, id: string) =>
      friendsIn(queries, friends, ownerId, id),
    list: (ownerId: string) =>
      queries.listOf(ownerId).pipe(Effect.withSpan("Circles.list")),
    removeFriend: (ownerId: string, id: string, handle: string) =>
      removeFriend(queries, friends, ownerId, id, handle),
    rename: (ownerId: string, id: string, name: string) =>
      queries
        .rename({ id, ownerId }, name)
        .pipe(Effect.flatMap(found), Effect.withSpan("Circles.rename")),
  };
});

/**
 * The Circles of their Owner, and the Friends in each. Every action takes the
 * Owner's id and touches only their Circles: another User's is not found, so
 * a Friend in it learns nothing of it. Only a Friend goes in a Circle; adding
 * one already in it, or removing one not in it, is no error.
 */
export class Circles extends Context.Service<Circles>()(
  "@zenvie/server/circles/Circles",
  {
    make: makeCircles,
  }
) {
  static readonly layer = Layer.effect(Circles, makeCircles).pipe(
    Layer.provide(Friends.layer)
  );
}
