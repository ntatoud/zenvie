import { Effect, Option, Schema } from "effect";
import { SqlSchema } from "effect/sql";
import { sql } from "kysely";
import type { RawBuilder } from "kysely";

import { Friend, Inviter } from "@zenvie/contracts/friends/friend";
import { executor } from "@zenvie/effect-kysely/kysely";

import { db } from "#/modules/database/index.ts";

const Token = Schema.Struct({ inviteToken: Schema.String });

const Pair = Schema.Struct({
  firstUserId: Schema.String,
  secondUserId: Schema.String,
});

/** The Friends of `userId`, each with the date they became Friends. */
const friendsQuery = (userId: string) =>
  db
    .selectFrom("friendships")
    .innerJoin("users", (join) =>
      join.on((eb) =>
        eb.or([
          eb.and([
            eb("friendships.firstUserId", "=", userId),
            eb("users.id", "=", eb.ref("friendships.secondUserId")),
          ]),
          eb.and([
            eb("friendships.secondUserId", "=", userId),
            eb("users.id", "=", eb.ref("friendships.firstUserId")),
          ]),
        ])
      )
    )
    .select([
      "users.id",
      "users.displayName",
      "users.handle",
      "users.pictureHash",
      "friendships.createdAt as friendsSince",
    ]);

/**
 * The Reservations `reserverId` holds on Wishes of `ownerId`'s Wishlists,
 * deleted and archived ones included.
 */
const reservationsAcross = (reserverId: string, ownerId: string) =>
  db
    .selectFrom("reservations")
    .innerJoin("wishes", "wishes.id", "reservations.wishId")
    .innerJoin("wishlists", "wishlists.id", "wishes.wishlistId")
    .where("reservations.userId", "=", reserverId)
    .where("wishlists.ownerId", "=", ownerId);

/** The queries of Invite links. */
const makeInviteQueries = Effect.gen(function* makeInviteQueries() {
  const execute = yield* executor;

  /** Sets the User's token to what `value` makes of `token`; answers the token kept. */
  const setToken = (value: (token: string) => string | RawBuilder<string>) =>
    SqlSchema.findOne({
      Request: Schema.Struct({ token: Schema.String, userId: Schema.String }),
      Result: Token,
      execute: ({ token, userId }) =>
        execute(
          db
            .updateTable("users")
            .set({ inviteToken: value(token) })
            .where("id", "=", userId)
            .returning("inviteToken")
        ),
    });

  // `token` is kept only while the User has none: a race of two first reads
  // ends on one token.
  const keepOrSetToken = setToken(
    (token) => sql<string>`coalesce(invite_token, ${token})`
  );

  const replaceToken = setToken((token) => token);

  const inviterWithToken = SqlSchema.findOneOption({
    Request: Schema.String,
    Result: Inviter,
    execute: (token) =>
      execute(
        db
          .selectFrom("users")
          .select(["id", "displayName", "handle", "pictureHash"])
          .where("inviteToken", "=", token)
      ),
  });

  return {
    inviterWithToken: (token: string) =>
      inviterWithToken(token).pipe(Effect.orDie),
    keepOrSetToken: (userId: string, token: string) =>
      keepOrSetToken({ token, userId }).pipe(
        Effect.map(({ inviteToken }) => inviteToken),
        Effect.orDie
      ),
    replaceToken: (userId: string, token: string) =>
      replaceToken({ token, userId }).pipe(
        Effect.map(({ inviteToken }) => inviteToken),
        Effect.orDie
      ),
  };
});

/** The queries that read Friends and Friendships. */
const makeFriendReadQueries = Effect.gen(function* makeFriendReadQueries() {
  const execute = yield* executor;

  const friendsOf = SqlSchema.findAll({
    Request: Schema.String,
    Result: Friend,
    execute: (userId) =>
      execute(
        friendsQuery(userId).orderBy("users.displayName").orderBy("users.id")
      ),
  });

  const friendWithHandle = SqlSchema.findOneOption({
    Request: Schema.Struct({ handle: Schema.String, userId: Schema.String }),
    Result: Friend,
    execute: ({ handle, userId }) =>
      execute(friendsQuery(userId).where("users.handle", "=", handle)),
  });

  const friendshipQuery = ({ firstUserId, secondUserId }: typeof Pair.Type) =>
    db
      .selectFrom("friendships")
      .select("firstUserId")
      .where("firstUserId", "=", firstUserId)
      .where("secondUserId", "=", secondUserId);

  const friendship = SqlSchema.findOneOption({
    Request: Pair,
    Result: Schema.Struct({ firstUserId: Schema.String }),
    execute: (pair) => execute(friendshipQuery(pair)),
  });

  // `for share`: a removal of the Friendship waits until the transaction
  // that read it ends.
  const heldFriendship = SqlSchema.findOneOption({
    Request: Pair,
    Result: Schema.Struct({ firstUserId: Schema.String }),
    execute: (pair) => execute(friendshipQuery(pair).forShare()),
  });

  return {
    friendWithHandle: (userId: string, handle: string) =>
      friendWithHandle({ handle, userId }).pipe(Effect.orDie),
    friendsOf: (userId: string) => friendsOf(userId).pipe(Effect.orDie),
    friendship: (pair: typeof Pair.Type) =>
      friendship(pair).pipe(Effect.map(Option.isSome), Effect.orDie),
    heldFriendship: (pair: typeof Pair.Type) =>
      heldFriendship(pair).pipe(Effect.map(Option.isSome), Effect.orDie),
  };
});

const makeFriendshipQueries = Effect.gen(function* makeFriendshipQueries() {
  const execute = yield* executor;

  const insertFriendship = SqlSchema.findOneOption({
    Request: Pair,
    Result: Schema.Struct({ firstUserId: Schema.String }),
    execute: (pair) =>
      execute(
        db
          .insertInto("friendships")
          .values(pair)
          .onConflict((conflict) =>
            conflict.columns(["firstUserId", "secondUserId"]).doNothing()
          )
          .returning("firstUserId")
      ),
  });

  const deleteFriendship = SqlSchema.findOneOption({
    Request: Pair,
    Result: Schema.Struct({ firstUserId: Schema.String }),
    execute: ({ firstUserId, secondUserId }) =>
      execute(
        db
          .deleteFrom("friendships")
          .where("firstUserId", "=", firstUserId)
          .where("secondUserId", "=", secondUserId)
          .returning("firstUserId")
      ),
  });

  // Both ways: each out of the other's Circles.
  const deleteCircleMembersBetween = SqlSchema.void({
    Request: Pair,
    execute: ({ firstUserId, secondUserId }) =>
      execute(
        db
          .deleteFrom("circleMembers")
          .where((eb) =>
            eb.or([
              eb.and([
                eb("friendId", "=", secondUserId),
                eb(
                  "circleId",
                  "in",
                  db
                    .selectFrom("circles")
                    .select("id")
                    .where("ownerId", "=", firstUserId)
                ),
              ]),
              eb.and([
                eb("friendId", "=", firstUserId),
                eb(
                  "circleId",
                  "in",
                  db
                    .selectFrom("circles")
                    .select("id")
                    .where("ownerId", "=", secondUserId)
                ),
              ]),
            ])
          )
      ),
  });

  // Both ways: each Friend out of every Audience of the other's Wishlists,
  // deleted ones included. A trigger turns a Some left naming nobody into
  // Only me (ADR 0010).
  const deleteAudiencesBetween = SqlSchema.void({
    Request: Pair,
    execute: ({ firstUserId, secondUserId }) =>
      execute(
        db
          .deleteFrom("wishlistAudienceFriends")
          .using("wishlists")
          .whereRef("wishlists.id", "=", "wishlistAudienceFriends.wishlistId")
          .where((eb) =>
            eb.or([
              eb.and([
                eb("wishlists.ownerId", "=", firstUserId),
                eb("wishlistAudienceFriends.friendId", "=", secondUserId),
              ]),
              eb.and([
                eb("wishlists.ownerId", "=", secondUserId),
                eb("wishlistAudienceFriends.friendId", "=", firstUserId),
              ]),
            ])
          )
      ),
  });

  // Soft, so another Friend's Reservation keeps its trace. The trigger
  // `wishes_delete_orphaned_secret` does the same on a creator's delete (ADR 0011).
  const deleteSecretWishesBetween = SqlSchema.void({
    Request: Pair,
    execute: ({ firstUserId, secondUserId }) => {
      const now = new Date();

      return execute(
        db
          .updateTable("wishes")
          .set({ deletedAt: now, updatedAt: now })
          .from("wishlists")
          .whereRef("wishlists.id", "=", "wishes.wishlistId")
          .where("wishes.deletedAt", "is", null)
          .where("wishlists.deletedAt", "is", null)
          .where((eb) =>
            eb.or([
              eb.and([
                eb("wishlists.ownerId", "=", firstUserId),
                eb("wishes.addedById", "=", secondUserId),
              ]),
              eb.and([
                eb("wishlists.ownerId", "=", secondUserId),
                eb("wishes.addedById", "=", firstUserId),
              ]),
            ])
          )
      );
    },
  });

  return {
    deleteAudiencesBetween: (pair: typeof Pair.Type) =>
      deleteAudiencesBetween(pair).pipe(Effect.orDie),
    deleteCircleMembersBetween: (pair: typeof Pair.Type) =>
      deleteCircleMembersBetween(pair).pipe(Effect.orDie),
    deleteFriendship: (pair: typeof Pair.Type) =>
      deleteFriendship(pair).pipe(Effect.map(Option.isSome), Effect.orDie),
    deleteSecretWishesBetween: (pair: typeof Pair.Type) =>
      deleteSecretWishesBetween(pair).pipe(Effect.orDie),
    // Whether it was new: already Friends inserts nothing.
    insertFriendship: (pair: typeof Pair.Type) =>
      insertFriendship(pair).pipe(Effect.map(Option.isSome), Effect.orDie),
  };
});

/** The queries of the Reservations held across a Friendship. */
const makeFriendReservationQueries = Effect.gen(
  function* makeFriendReservationQueries() {
    const execute = yield* executor;

    const countReservations = SqlSchema.findOne({
      Request: Schema.Struct({ ownerId: Schema.String, userId: Schema.String }),
      Result: Schema.Struct({ count: Schema.Int }),
      execute: ({ ownerId, userId }) =>
        execute(
          reservationsAcross(userId, ownerId).select(
            // `count` is a bigint, which drivers answer as a string.
            sql<number>`count(*)::int`.as("count")
          )
        ),
    });

    const displayName = SqlSchema.findOne({
      Request: Schema.String,
      Result: Schema.Struct({ displayName: Schema.String }),
      execute: (userId) =>
        execute(
          db.selectFrom("users").select("displayName").where("id", "=", userId)
        ),
    });

    // Both ways: the Reservations of each on the other's Wishes.
    const deleteReservationsBetween = SqlSchema.void({
      Request: Pair,
      execute: ({ firstUserId, secondUserId }) =>
        execute(
          db
            .deleteFrom("reservations")
            .where((eb) =>
              eb.or([
                eb(
                  "wishId",
                  "in",
                  reservationsAcross(firstUserId, secondUserId).select(
                    "reservations.wishId"
                  )
                ),
                eb(
                  "wishId",
                  "in",
                  reservationsAcross(secondUserId, firstUserId).select(
                    "reservations.wishId"
                  )
                ),
              ])
            )
        ),
    });

    return {
      countReservations: (userId: string, ownerId: string) =>
        countReservations({ ownerId, userId }).pipe(
          Effect.map(({ count }) => count),
          Effect.orDie
        ),
      deleteReservationsBetween: (pair: typeof Pair.Type) =>
        deleteReservationsBetween(pair).pipe(Effect.orDie),
      /** The display name of `userId`, who must exist. */
      displayName: (userId: string) =>
        displayName(userId).pipe(
          Effect.map((user) => user.displayName),
          Effect.orDie
        ),
    };
  }
);

/**
 * The queries of Friends and Invite links. A SqlError, or a row that does not
 * decode, is a defect.
 */
export const makeFriendsQueries = Effect.gen(function* makeFriendsQueries() {
  return {
    ...(yield* makeInviteQueries),
    ...(yield* makeFriendReadQueries),
    ...(yield* makeFriendshipQueries),
    ...(yield* makeFriendReservationQueries),
  };
});
