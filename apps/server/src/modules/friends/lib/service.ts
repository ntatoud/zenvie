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
import { HANDLE_PATTERN } from "@zenvie/contracts/users/handle";

import { inTransaction } from "#/modules/database/index.ts";
import { makeFriendsQueries } from "#/modules/friends/lib/queries.ts";
import { Notifications } from "#/modules/notifications/index.ts";

const TOKEN_BYTES = 16;

/** 128 random bits, base64url: 22 characters. */
const newToken = Effect.sync(() =>
  Base64Url.encode(
    globalThis.crypto.getRandomValues(new Uint8Array(TOKEN_BYTES))
  )
);

/**
 * The pair of Users in the order `friendships` requires: the smaller id
 * first. Canonical uuids are lowercase hex at fixed positions: they sort as
 * strings the way Postgres sorts them.
 */
const pairOf = (userId: string, otherId: string) =>
  userId < otherId
    ? { firstUserId: userId, secondUserId: otherId }
    : { firstUserId: otherId, secondUserId: userId };

type Queries = Effect.Success<typeof makeFriendsQueries>;

// A token of another shape is answered before the query: Postgres
// refuses some bytes (NUL) outright, which would be a 500.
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

// The inviter learns that their link was accepted; the User who accepted it
// already knows.
const accept = Effect.fn("Friends.accept")(function* accept(
  queries: Queries,
  notifications: Notifications["Service"],
  userId: string,
  token: string
) {
  const inviter = yield* inviterWithToken(queries, token);

  if (
    inviter.id !== userId &&
    (yield* queries.insertFriendship(pairOf(userId, inviter.id)))
  ) {
    yield* notifications.leave({
      causedBy: userId,
      kind: "new-friend",
      subjectId: userId,
      userId: inviter.id,
    });
  }

  return AcceptedInvite.make({ inviterHandle: inviter.handle });
});

// Handles are stored lowercase. Any other shape is no User, answered
// before the query: Postgres refuses some bytes (NUL) outright.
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

// The Friendship goes first: once it is gone, nothing new crosses it and the
// deletes that follow take every one left. Only the other User is told, and
// only of their own Reservations: an Owner never learns of Reservations.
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

const makeFriends = Effect.gen(function* makeFriends() {
  const queries = yield* makeFriendsQueries;
  const notifications = yield* Notifications;
  const sql = yield* SqlClient.SqlClient;

  return {
    accept: (userId: string, token: string) =>
      accept(queries, notifications, userId, token).pipe(inTransaction(sql)),
    friend: (userId: string, handle: string) => friend(queries, userId, handle),
    // Inside a transaction, a removal of the Friendship waits for it to
    // end, then deletes what it wrote across the Friendship.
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
  };
});

/**
 * Accepting an Invite link makes both Users Friends at once: sending it was
 * the inviter's consent. Ending a Friendship undoes everything across it,
 * both ways: Reservations, Circles, Audiences and Secret Wishes.
 */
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
