import { Effect, Option, Schema } from "effect";
import { SqlSchema } from "effect/sql";
import { sql } from "kysely";
import type { RawBuilder } from "kysely";

import { Friend } from "@zenvie/contracts/friends/friend";
import { executor } from "@zenvie/effect-kysely/kysely";

import { db } from "#/modules/database/index.ts";
import { makeRequestQueries } from "#/modules/friends/lib/request-queries.ts";
import { makeSearchQueries } from "#/modules/friends/lib/search-queries.ts";
import { UserRow } from "#/modules/friends/lib/user-row.ts";
import { makePictureUrls } from "#/modules/profile-pictures/index.ts";
import {
  makeContributorQueries,
  makeReservationsBetweenQueries,
} from "#/modules/reservations/index.ts";

const Token = Schema.Struct({ inviteToken: Schema.String });

const FriendRow = Schema.Struct({
  ...UserRow.fields,
  friendsSince: Schema.DateTimeUtcFromDate,
});

const Pair = Schema.Struct({
  firstUserId: Schema.String,
  secondUserId: Schema.String,
});

export const friendshipsWith = (userId: string) =>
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
    );

const friendsQuery = (userId: string) =>
  friendshipsWith(userId).select([
    "users.id",
    "users.displayName",
    "users.handle",
    "users.pictureHash",
    "friendships.createdAt as friendsSince",
  ]);

const makeInviteQueries = Effect.gen(function* makeInviteQueries() {
  const execute = yield* executor;
  const { withPictureUrl } = yield* makePictureUrls;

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

  const keepOrSetToken = setToken(
    (token) => sql<string>`coalesce(invite_token, ${token})`
  );

  const replaceToken = setToken((token) => token);

  const inviterWithToken = SqlSchema.findOneOption({
    Request: Schema.String,
    Result: UserRow,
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
      inviterWithToken(token).pipe(
        Effect.map(Option.map(withPictureUrl)),
        Effect.orDie
      ),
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

const makeFriendReadQueries = Effect.gen(function* makeFriendReadQueries() {
  const execute = yield* executor;
  const { withPictureUrl } = yield* makePictureUrls;

  const toFriend = (row: typeof FriendRow.Type) =>
    Friend.make(withPictureUrl(row));

  const friendsOf = SqlSchema.findAll({
    Request: Schema.String,
    Result: FriendRow,
    execute: (userId) =>
      execute(
        friendsQuery(userId).orderBy("users.displayName").orderBy("users.id")
      ),
  });

  const friendWithHandle = SqlSchema.findOneOption({
    Request: Schema.Struct({ handle: Schema.String, userId: Schema.String }),
    Result: FriendRow,
    execute: ({ handle, userId }) =>
      execute(friendsQuery(userId).where("users.handle", "=", handle)),
  });

  // WARNING: `for share`, so a removal of the Friendship waits for this transaction.
  const heldFriendship = SqlSchema.findOneOption({
    Request: Pair,
    Result: Schema.Struct({ firstUserId: Schema.String }),
    execute: ({ firstUserId, secondUserId }) =>
      execute(
        db
          .selectFrom("friendships")
          .select("firstUserId")
          .where("firstUserId", "=", firstUserId)
          .where("secondUserId", "=", secondUserId)
          .forShare()
      ),
  });

  return {
    friendWithHandle: (userId: string, handle: string) =>
      friendWithHandle({ handle, userId }).pipe(
        Effect.map(Option.map(toFriend)),
        Effect.orDie
      ),
    friendsOf: (userId: string) =>
      friendsOf(userId).pipe(
        Effect.map((rows) => rows.map(toFriend)),
        Effect.orDie
      ),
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

  // WARNING: the Audience rows, then their Wishlists (ADR 0010), both before the Secret Wishes: the trigger that narrows an Audience updates its Wishlist at commit.
  const lockAudienceWishlistsBetween = SqlSchema.findAll({
    Request: Pair,
    Result: Schema.Struct({ id: Schema.String }),
    execute: ({ firstUserId, secondUserId }) =>
      execute(
        db
          .selectFrom("wishlistAudienceFriends")
          .innerJoin(
            "wishlists",
            "wishlists.id",
            "wishlistAudienceFriends.wishlistId"
          )
          .select("wishlists.id")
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
          .orderBy("wishlists.id")
          .forUpdate("wishlistAudienceFriends")
      ).pipe(
        Effect.tap((rows) =>
          rows.length === 0
            ? Effect.void
            : execute(
                db
                  .selectFrom("wishlists")
                  .select("id")
                  .where(
                    "id",
                    "in",
                    rows.map(({ id }) => id)
                  )
                  .orderBy("id")
                  .forUpdate()
              )
        )
      ),
  });

  // WARNING: a trigger turns an Audience left naming nobody into Only me (ADR 0010).
  const deleteAudiencesBetween = (pair: typeof Pair.Type) =>
    lockAudienceWishlistsBetween(pair).pipe(
      Effect.flatMap((wishlists) =>
        wishlists.length === 0
          ? Effect.void
          : execute(
              db
                .deleteFrom("wishlistAudienceFriends")
                .where(
                  "wishlistId",
                  "in",
                  wishlists.map(({ id }) => id)
                )
                .where("friendId", "in", [pair.firstUserId, pair.secondUserId])
            )
      )
    );

  // WARNING: in id order, as a delete of Wish pictures locks them, so the two never deadlock.
  const lockSecretWishesBetween = ({
    firstUserId,
    secondUserId,
  }: typeof Pair.Type) =>
    execute(
      db
        .selectFrom("wishes")
        .innerJoin("wishlists", "wishlists.id", "wishes.wishlistId")
        .select("wishes.id")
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
        .orderBy("wishes.id")
        .forUpdate("wishes")
    );

  // WARNING: soft, as the trigger `wishes_delete_orphaned_secret` does on a creator's delete (ADR 0011).
  const deleteSecretWishesBetween = SqlSchema.findAll({
    Request: Pair,
    Result: Schema.Struct({ id: Schema.String }),
    execute: (pair) =>
      lockSecretWishesBetween(pair).pipe(
        Effect.flatMap((locked) => {
          const now = new Date();
          const ids = locked.map(({ id }) => id);

          return ids.length === 0
            ? Effect.succeed([])
            : execute(
                db
                  .updateTable("wishes")
                  .set({ deletedAt: now, updatedAt: now })
                  .where("id", "in", ids)
                  .returning("id")
              );
        })
      ),
  });

  return {
    deleteAudiencesBetween: (pair: typeof Pair.Type) =>
      deleteAudiencesBetween(pair).pipe(Effect.asVoid, Effect.orDie),
    deleteCircleMembersBetween: (pair: typeof Pair.Type) =>
      deleteCircleMembersBetween(pair).pipe(Effect.orDie),
    deleteFriendship: (pair: typeof Pair.Type) =>
      deleteFriendship(pair).pipe(Effect.map(Option.isSome), Effect.orDie),
    deleteSecretWishesBetween: (pair: typeof Pair.Type) =>
      deleteSecretWishesBetween(pair).pipe(
        Effect.map((rows) => rows.map(({ id }) => id)),
        Effect.orDie
      ),
    insertFriendship: (pair: typeof Pair.Type) =>
      insertFriendship(pair).pipe(Effect.map(Option.isSome), Effect.orDie),
  };
});

const makeFriendReservationQueries = Effect.gen(
  function* makeFriendReservationQueries() {
    const execute = yield* executor;

    const displayName = SqlSchema.findOne({
      Request: Schema.String,
      Result: Schema.Struct({ displayName: Schema.String }),
      execute: (userId) =>
        execute(
          db.selectFrom("users").select("displayName").where("id", "=", userId)
        ),
    });

    return {
      ...(yield* makeReservationsBetweenQueries),
      displayName: (userId: string) =>
        displayName(userId).pipe(
          Effect.map((user) => user.displayName),
          Effect.orDie
        ),
      endedBetween: (yield* makeContributorQueries).endedBetween,
    };
  }
);

/**
 * The queries of Friends, Friend requests and Invite links. A SqlError, or a row that does not
 * decode, is a defect.
 */
export const makeFriendsQueries = Effect.gen(function* makeFriendsQueries() {
  return {
    ...(yield* makeInviteQueries),
    ...(yield* makeFriendReadQueries),
    ...(yield* makeFriendshipQueries),
    ...(yield* makeFriendReservationQueries),
    ...(yield* makeSearchQueries),
    ...(yield* makeRequestQueries),
  };
});
