import { Context, Effect, Layer, Option } from "effect";
import { Base64Url } from "effect/encoding";
import { SqlClient } from "effect/sql";

import {
  AcceptedInvite,
  FriendNotFound,
  FriendRemoval,
  INVITE_TOKEN_PATTERN,
  Invite,
  InviteLink,
  InviteNotFound,
} from "@zenvie/contracts/friends/friend";
import {
  FriendRequestNotFound,
  SentFriendRequest,
  UserNotFound,
} from "@zenvie/contracts/friends/friend-request";
import {
  USER_SEARCH_LIMIT,
  UserSearch,
} from "@zenvie/contracts/friends/user-search";
import { HANDLE_PATTERN } from "@zenvie/contracts/users/handle";

import { inTransaction } from "#/modules/database/index.ts";
import { makeFriendsQueries } from "#/modules/friends/lib/queries.ts";
import { Notifications } from "#/modules/notifications/index.ts";

const TOKEN_BYTES = 16;

const newToken = Effect.sync(() =>
  Base64Url.encode(
    globalThis.crypto.getRandomValues(new Uint8Array(TOKEN_BYTES))
  )
);

const pairOf = (userId: string, otherId: string) =>
  userId < otherId
    ? { firstUserId: userId, secondUserId: otherId }
    : { firstUserId: otherId, secondUserId: userId };

type Queries = Effect.Success<typeof makeFriendsQueries>;

const inviterWithToken = (queries: Queries, token: string) =>
  (INVITE_TOKEN_PATTERN.test(token)
    ? queries.inviterWithToken(token)
    : Effect.succeedNone
  ).pipe(Effect.flatMap(Effect.fromOption(() => InviteNotFound.make({}))));

const inviteLink = Effect.fn("Friends.inviteLink")(function* inviteLink(
  queries: Queries,
  userId: string
) {
  const token = yield* newToken;

  return InviteLink.make({
    token: yield* queries.keepOrSetToken(userId, token),
  });
});

const regenerateInviteLink = Effect.fn("Friends.regenerateInviteLink")(
  function* regenerateInviteLink(queries: Queries, userId: string) {
    const token = yield* newToken;

    return InviteLink.make({
      token: yield* queries.replaceToken(userId, token),
    });
  }
);

const invite = Effect.fn("Friends.invite")(function* invite(
  queries: Queries,
  token: string
) {
  return Invite.make({ inviter: yield* inviterWithToken(queries, token) });
});

const befriend = Effect.fn("Friends.befriend")(function* befriend(
  queries: Queries,
  notifications: Notifications["Service"],
  userId: string,
  otherId: string
) {
  yield* queries.deleteRequestsBetween(userId, otherId);

  if (yield* queries.insertFriendship(pairOf(userId, otherId))) {
    yield* notifications.leave({
      causedBy: userId,
      kind: "new-friend",
      subjectId: userId,
      userId: otherId,
    });
  }
});

const accept = Effect.fn("Friends.accept")(function* accept(
  queries: Queries,
  notifications: Notifications["Service"],
  userId: string,
  token: string
) {
  const inviter = yield* inviterWithToken(queries, token);

  if (inviter.id !== userId) {
    yield* befriend(queries, notifications, userId, inviter.id);
  }

  return AcceptedInvite.make({ inviterHandle: inviter.handle });
});

const otherUser = <E>(
  queries: Queries,
  userId: string,
  handle: string,
  notFound: () => E
) => {
  const lowercased = handle.toLowerCase();

  return (
    HANDLE_PATTERN.test(lowercased)
      ? queries.otherUserWithHandle(userId, lowercased)
      : Effect.succeedNone
  ).pipe(Effect.flatMap(Effect.fromOption(notFound)));
};

const requestNotFound = () => FriendRequestNotFound.make({});

const orRequestNotFound = (found: boolean) =>
  found ? Effect.void : Effect.fail(requestNotFound());

const sendRequest = Effect.fn("Friends.sendRequest")(function* sendRequest(
  queries: Queries,
  notifications: Notifications["Service"],
  userId: string,
  handle: string
) {
  const other = yield* otherUser(queries, userId, handle, () =>
    UserNotFound.make({})
  );

  const theirs = { recipientId: userId, requesterId: other.id };
  const friends = SentFriendRequest.make({ status: "friends" });

  const answerTheirs = Effect.gen(function* answerTheirs() {
    if (yield* queries.deleteRequest(theirs)) {
      yield* befriend(queries, notifications, userId, other.id);

      return Option.some(friends);
    }

    return Option.none();
  });

  const answered = yield* answerTheirs;

  if (Option.isSome(answered)) {
    return answered.value;
  }

  if (Option.isSome(yield* queries.friendWithHandle(userId, other.handle))) {
    return friends;
  }

  const sent = yield* queries.insertRequest({
    recipientId: other.id,
    requesterId: userId,
  });

  return sent
    ? SentFriendRequest.make({ status: "pending" })
    : Option.getOrElse(yield* answerTheirs, () =>
        SentFriendRequest.make({ status: "pending" })
      );
});

const acceptRequest = Effect.fn("Friends.acceptRequest")(
  function* acceptRequest(
    queries: Queries,
    notifications: Notifications["Service"],
    userId: string,
    handle: string
  ) {
    const other = yield* otherUser(queries, userId, handle, requestNotFound);

    yield* orRequestNotFound(
      yield* queries.deleteUndeclinedRequest({
        recipientId: userId,
        requesterId: other.id,
      })
    );

    yield* befriend(queries, notifications, userId, other.id);

    return yield* friend(queries, userId, other.handle).pipe(Effect.orDie);
  }
);

const declineRequest = Effect.fn("Friends.declineRequest")(
  function* declineRequest(queries: Queries, userId: string, handle: string) {
    const other = yield* otherUser(queries, userId, handle, requestNotFound);

    yield* orRequestNotFound(
      yield* queries.declineRequest({
        recipientId: userId,
        requesterId: other.id,
      })
    );
  }
);

const cancelRequest = Effect.fn("Friends.cancelRequest")(
  function* cancelRequest(queries: Queries, userId: string, handle: string) {
    const other = yield* otherUser(queries, userId, handle, requestNotFound);

    yield* orRequestNotFound(
      yield* queries.deleteRequest({
        recipientId: other.id,
        requesterId: userId,
      })
    );
  }
);

const friend = Effect.fn("Friends.friend")(function* friend(
  queries: Queries,
  userId: string,
  handle: string
) {
  const lowercased = handle.toLowerCase();

  const found = HANDLE_PATTERN.test(lowercased)
    ? yield* queries.friendWithHandle(userId, lowercased)
    : Option.none();

  return yield* Effect.fromOption(found, () => FriendNotFound.make({}));
});

const removal = Effect.fn("Friends.removal")(function* removal(
  queries: Queries,
  userId: string,
  handle: string
) {
  const { id } = yield* friend(queries, userId, handle);

  return FriendRemoval.make({
    reservations: yield* queries.countReservations(userId, id),
  });
});

const remove = Effect.fn("Friends.remove")(function* remove(
  queries: Queries,
  notifications: Notifications["Service"],
  userId: string,
  handle: string
) {
  const { id } = yield* friend(queries, userId, handle);
  const pair = pairOf(userId, id);

  if (!(yield* queries.deleteFriendship(pair))) {
    return yield* Effect.fail(FriendNotFound.make({}));
  }

  if ((yield* queries.countReservations(id, userId)) > 0) {
    yield* notifications.leave({
      causedBy: userId,
      details: { friendName: yield* queries.displayName(userId) },
      kind: "reservations-cancelled",
      subjectId: userId,
      userId: id,
    });
  }

  yield* queries.deleteCircleMembersBetween(pair);
  yield* queries.deleteAudiencesBetween(pair);
  yield* queries.deleteSecretWishesBetween(pair);

  return yield* queries.deleteReservationsBetween(pair);
});

const search = Effect.fn("Friends.search")(function* search(
  queries: Queries,
  userId: string,
  query: string
) {
  const users = yield* queries.usersMatching(
    userId,
    query,
    USER_SEARCH_LIMIT + 1
  );

  return UserSearch.make({
    hasMore: users.length > USER_SEARCH_LIMIT,
    users: users.slice(0, USER_SEARCH_LIMIT),
  });
});

const makeFriends = Effect.gen(function* makeFriends() {
  const queries = yield* makeFriendsQueries;
  const notifications = yield* Notifications;
  const sql = yield* SqlClient.SqlClient;

  return {
    accept: (userId: string, token: string) =>
      accept(queries, notifications, userId, token).pipe(inTransaction(sql)),
    acceptRequest: (userId: string, handle: string) =>
      acceptRequest(queries, notifications, userId, handle).pipe(
        inTransaction(sql)
      ),
    cancelRequest: (userId: string, handle: string) =>
      cancelRequest(queries, userId, handle),
    declineRequest: (userId: string, handle: string) =>
      declineRequest(queries, userId, handle),
    friend: (userId: string, handle: string) => friend(queries, userId, handle),
    holdFriendship: (userId: string, otherId: string) =>
      queries
        .heldFriendship(pairOf(userId, otherId))
        .pipe(Effect.withSpan("Friends.holdFriendship")),
    invite: (token: string) => invite(queries, token),
    inviteLink: (userId: string) => inviteLink(queries, userId),
    list: (userId: string) =>
      queries.friendsOf(userId).pipe(Effect.withSpan("Friends.list")),
    regenerateInviteLink: (userId: string) =>
      regenerateInviteLink(queries, userId),
    removal: (userId: string, handle: string) =>
      removal(queries, userId, handle),
    remove: (userId: string, handle: string) =>
      remove(queries, notifications, userId, handle).pipe(inTransaction(sql)),
    requests: (userId: string) =>
      queries.requestsOf(userId).pipe(Effect.withSpan("Friends.requests")),
    search: (userId: string, query: string) => search(queries, userId, query),
    sendRequest: (userId: string, handle: string) =>
      sendRequest(queries, notifications, userId, handle).pipe(
        inTransaction(sql)
      ),
  };
});

export class Friends extends Context.Service<Friends>()(
  "@zenvie/server/friends/Friends",
  {
    make: makeFriends,
  }
) {
  static readonly layer = Layer.effect(Friends, makeFriends).pipe(
    Layer.provide(Notifications.layer)
  );
}
