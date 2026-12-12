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
import { tellEndedContributions } from "#/modules/reservations/index.ts";
import { WishPictures } from "#/modules/wish-pictures/index.ts";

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

type Befriending = "new-friend" | "friend-request-accepted";

const befriend = Effect.fn("Friends.befriend")(function* befriend(
  queries: Queries,
  notifications: Notifications["Service"],
  userId: string,
  otherId: string,
  kind: Befriending = "new-friend"
) {
  yield* queries.deleteRequestsBetween(userId, otherId);

  if (yield* queries.insertFriendship(pairOf(userId, otherId))) {
    yield* notifications.leave({
      causedBy: userId,
      kind,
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

const withHandle = <A, E>(
  handle: string,
  lookup: (lowercased: string) => Effect.Effect<Option.Option<A>>,
  notFound: () => E
) => {
  const lowercased = handle.toLowerCase();

  return (
    HANDLE_PATTERN.test(lowercased) ? lookup(lowercased) : Effect.succeedNone
  ).pipe(Effect.flatMap(Effect.fromOption(notFound)));
};

const otherUser = <E>(
  queries: Queries,
  userId: string,
  handle: string,
  notFound: () => E
) =>
  withHandle(
    handle,
    (lowercased) => queries.otherUserWithHandle(userId, lowercased),
    notFound
  );

const requestNotFound = () => FriendRequestNotFound.make({});

const orRequestNotFound = (found: boolean) =>
  found ? Effect.void : Effect.fail(requestNotFound());

const FRIENDS = SentFriendRequest.make({ status: "friends" });

const PENDING = SentFriendRequest.make({ status: "pending" });

const befriendIfAsked = Effect.fn("Friends.befriendIfAsked")(
  function* befriendIfAsked(
    queries: Queries,
    notifications: Notifications["Service"],
    userId: string,
    otherId: string
  ) {
    const asked = yield* queries.deleteRequest({
      recipientId: userId,
      requesterId: otherId,
    });

    if (asked) {
      yield* befriend(
        queries,
        notifications,
        userId,
        otherId,
        "friend-request-accepted"
      );
    }

    return asked;
  }
);

const sendRequest = Effect.fn("Friends.sendRequest")(function* sendRequest(
  queries: Queries,
  notifications: Notifications["Service"],
  userId: string,
  handle: string
) {
  const other = yield* otherUser(queries, userId, handle, () =>
    UserNotFound.make({})
  );

  const askedBack = befriendIfAsked(queries, notifications, userId, other.id);

  if (
    (yield* askedBack) ||
    Option.isSome(yield* queries.friendWithHandle(userId, other.handle))
  ) {
    return FRIENDS;
  }

  const sent = yield* queries.insertRequest({
    recipientId: other.id,
    requesterId: userId,
  });

  if (sent) {
    yield* notifications.leave({
      causedBy: userId,
      kind: "friend-request",
      subjectId: userId,
      userId: other.id,
    });
  }

  // WARNING: a send that lost a race to the other's lands on the pair's unique index; look for theirs once more.
  return sent || !(yield* askedBack) ? PENDING : FRIENDS;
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

    yield* befriend(
      queries,
      notifications,
      userId,
      other.id,
      "friend-request-accepted"
    );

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

const friend = (queries: Queries, userId: string, handle: string) =>
  withHandle(
    handle,
    (lowercased) => queries.friendWithHandle(userId, lowercased),
    () => FriendNotFound.make({})
  ).pipe(Effect.withSpan("Friends.friend"));

const removal = Effect.fn("Friends.removal")(function* removal(
  queries: Queries,
  userId: string,
  handle: string
) {
  const { id } = yield* friend(queries, userId, handle);

  return FriendRemoval.make({
    contributions: yield* queries.countContributions(userId, id),
    reservations: yield* queries.countReservations(userId, id),
  });
});

const remove = Effect.fn("Friends.remove")(function* remove(
  queries: Queries,
  notifications: Notifications["Service"],
  pictures: WishPictures["Service"],
  userId: string,
  handle: string
) {
  const { id } = yield* friend(queries, userId, handle);
  const pair = pairOf(userId, id);

  if (!(yield* queries.deleteFriendship(pair))) {
    return yield* Effect.fail(FriendNotFound.make({}));
  }

  const reservations = yield* queries.countReservations(id, userId);
  const contributions = yield* queries.countContributions(id, userId);

  if (reservations + contributions > 0) {
    const friendName = yield* queries.displayName(userId);

    yield* notifications.leave({
      causedBy: userId,
      details:
        reservations === 0 ? { contributed: true, friendName } : { friendName },
      kind: "reservations-cancelled",
      subjectId: userId,
      userId: id,
    });
  }

  yield* queries.deleteCircleMembersBetween(pair);
  yield* queries.deleteAudiencesBetween(pair);

  const dropped = yield* pictures.dropAmong(
    yield* queries.deleteSecretWishesBetween(pair)
  );

  yield* queries.lockReservationsBetween(pair);

  const ended = yield* queries.endedBetween(pair);

  yield* queries.deleteReservationsBetween(pair);
  yield* queries.deleteContributionsBetween(pair);
  yield* tellEndedContributions(notifications, userId, ended);

  return { dropped };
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
  const pictures = yield* WishPictures;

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
      remove(queries, notifications, pictures, userId, handle).pipe(
        inTransaction(sql),
        Effect.flatMap(({ dropped }) => pictures.deleteAll(dropped))
      ),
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
    Layer.provide([Notifications.layer, WishPictures.layer])
  );
}
