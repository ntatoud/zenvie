import { Effect, Option, Schema } from "effect";
import { SqlSchema } from "effect/sql";

import { FriendRequest } from "@zenvie/contracts/friends/friend-request";
import { executor } from "@zenvie/effect-kysely/kysely";

import { db } from "#/modules/database/index.ts";
import { UserRow } from "#/modules/friends/lib/user-row.ts";
import { makePictureUrls } from "#/modules/profile-pictures/index.ts";

const Pending = Schema.Struct({
  recipientId: Schema.String,
  requesterId: Schema.String,
});

const Requested = Schema.Struct({ requesterId: Schema.String });

const RequestRow = Schema.Struct({
  ...UserRow.fields,
  sentAt: Schema.DateTimeUtcFromDate,
});

const found = <A, E>(effect: Effect.Effect<Option.Option<A>, E>) =>
  effect.pipe(Effect.map(Option.isSome), Effect.orDie);

const requestsJoining = (side: "recipientId" | "requesterId") =>
  db
    .selectFrom("friendRequests")
    .innerJoin("users", "users.id", `friendRequests.${side}`)
    .select([
      "users.id",
      "users.displayName",
      "users.handle",
      "users.pictureHash",
      "friendRequests.createdAt as sentAt",
    ]);

/** Leaves out a declined request: it leaves the recipient's list. */
export const receivedRequestsOf = (userId: string) =>
  requestsJoining("requesterId")
    .where("friendRequests.recipientId", "=", userId)
    .where("friendRequests.declinedAt", "is", null);

/** Includes a silently declined request: its requester still sees it pending. */
export const sentRequestsOf = (userId: string) =>
  requestsJoining("recipientId").where(
    "friendRequests.requesterId",
    "=",
    userId
  );

/**
 * The queries of Friend requests. A SqlError, or a row that does not decode,
 * is a defect.
 */
export const makeRequestQueries = Effect.gen(function* makeRequestQueries() {
  const execute = yield* executor;
  const { withPictureUrl } = yield* makePictureUrls;

  const toRequest = (row: typeof RequestRow.Type) =>
    FriendRequest.make(withPictureUrl(row));

  const received = SqlSchema.findAll({
    Request: Schema.String,
    Result: RequestRow,
    execute: (userId) =>
      execute(
        receivedRequestsOf(userId)
          .orderBy("friendRequests.createdAt", "desc")
          .orderBy("users.id")
      ),
  });

  const sent = SqlSchema.findAll({
    Request: Schema.String,
    Result: RequestRow,
    execute: (userId) =>
      execute(
        sentRequestsOf(userId).orderBy("users.displayName").orderBy("users.id")
      ),
  });

  const otherUserWithHandle = SqlSchema.findOneOption({
    Request: Schema.Struct({ handle: Schema.String, userId: Schema.String }),
    Result: UserRow,
    execute: ({ handle, userId }) =>
      execute(
        db
          .selectFrom("users")
          .select(["id", "displayName", "handle", "pictureHash"])
          .where("handle", "=", handle)
          .where("id", "!=", userId)
      ),
  });

  // WARNING: no conflict target, so a request the other way, raced in, is no error: the pair's unique index skips it.
  const insertRequest = SqlSchema.findOneOption({
    Request: Pending,
    Result: Requested,
    execute: (request) =>
      execute(
        db
          .insertInto("friendRequests")
          .values(request)
          .onConflict((conflict) => conflict.doNothing())
          .returning("requesterId")
      ),
  });

  const deleteRequestOf = (declined: "any" | "undeclined") =>
    SqlSchema.findOneOption({
      Request: Pending,
      Result: Requested,
      execute: ({ recipientId, requesterId }) =>
        execute(
          db
            .deleteFrom("friendRequests")
            .where("requesterId", "=", requesterId)
            .where("recipientId", "=", recipientId)
            .$if(declined === "undeclined", (query) =>
              query.where("declinedAt", "is", null)
            )
            .returning("requesterId")
        ),
    });

  const deleteRequest = deleteRequestOf("any");

  const deleteUndeclinedRequest = deleteRequestOf("undeclined");

  const declineRequest = SqlSchema.findOneOption({
    Request: Pending,
    Result: Requested,
    execute: ({ recipientId, requesterId }) =>
      execute(
        db
          .updateTable("friendRequests")
          .set({ declinedAt: new Date() })
          .where("requesterId", "=", requesterId)
          .where("recipientId", "=", recipientId)
          .where("declinedAt", "is", null)
          .returning("requesterId")
      ),
  });

  const deleteRequestsBetween = SqlSchema.void({
    Request: Schema.Struct({ otherId: Schema.String, userId: Schema.String }),
    execute: ({ otherId, userId }) =>
      execute(
        db
          .deleteFrom("friendRequests")
          .where((eb) =>
            eb.or([
              eb.and([
                eb("requesterId", "=", userId),
                eb("recipientId", "=", otherId),
              ]),
              eb.and([
                eb("requesterId", "=", otherId),
                eb("recipientId", "=", userId),
              ]),
            ])
          )
      ),
  });

  return {
    declineRequest: (request: typeof Pending.Type) =>
      found(declineRequest(request)),
    deleteRequest: (request: typeof Pending.Type) =>
      found(deleteRequest(request)),
    deleteRequestsBetween: (userId: string, otherId: string) =>
      deleteRequestsBetween({ otherId, userId }).pipe(Effect.orDie),
    deleteUndeclinedRequest: (request: typeof Pending.Type) =>
      found(deleteUndeclinedRequest(request)),
    insertRequest: (request: typeof Pending.Type) =>
      found(insertRequest(request)),
    otherUserWithHandle: (userId: string, handle: string) =>
      otherUserWithHandle({ handle, userId }).pipe(
        Effect.map(Option.map(withPictureUrl)),
        Effect.orDie
      ),
    requestsOf: (userId: string) =>
      Effect.all({ received: received(userId), sent: sent(userId) }).pipe(
        Effect.map((requests) => ({
          received: requests.received.map(toRequest),
          sent: requests.sent.map(toRequest),
        })),
        Effect.orDie
      ),
  };
});
