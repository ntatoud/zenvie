import { Effect, Schema } from "effect";
import { SqlSchema } from "effect/sql";

import {
  ExportedFriend,
  ExportedFriendRequest,
} from "@zenvie/contracts/auth/data-export";
import { executor } from "@zenvie/effect-kysely/kysely";

import { AppUrl } from "#/env.ts";
import { db } from "#/modules/database/index.ts";
import { friendshipsWith } from "#/modules/friends/lib/queries.ts";
import { requestsJoining } from "#/modules/friends/lib/request-queries.ts";

export const makeFriendExportQueries = Effect.gen(
  function* makeFriendExportQueries() {
    const execute = yield* executor;

    const friendsOf = SqlSchema.findAll({
      Request: Schema.String,
      Result: ExportedFriend,
      execute: (id) =>
        execute(
          friendshipsWith(id)
            .select([
              "users.displayName",
              "friendships.createdAt as friendsSince",
              "users.handle",
            ])
            .orderBy("users.handle")
        ),
    });

    const receivedRequests = SqlSchema.findAll({
      Request: Schema.String,
      Result: ExportedFriendRequest,
      execute: (id) =>
        execute(
          requestsJoining("requesterId")
            .where("friendRequests.recipientId", "=", id)
            .where("friendRequests.declinedAt", "is", null)
            .orderBy("users.handle")
        ),
    });

    const sentRequests = SqlSchema.findAll({
      Request: Schema.String,
      Result: ExportedFriendRequest,
      execute: (id) =>
        execute(
          requestsJoining("recipientId")
            .where("friendRequests.requesterId", "=", id)
            .orderBy("users.handle")
        ),
    });

    const friendRequestsOf = (id: string) =>
      Effect.all({ received: receivedRequests(id), sent: sentRequests(id) });

    const inviteToken = SqlSchema.findOne({
      Request: Schema.String,
      Result: Schema.Struct({ inviteToken: Schema.NullOr(Schema.String) }),
      execute: (id) =>
        execute(
          db.selectFrom("users").select("inviteToken").where("id", "=", id)
        ),
    });

    const inviteLinkOf = (id: string) =>
      Effect.all([inviteToken(id), AppUrl]).pipe(
        Effect.map(([{ inviteToken: token }, appUrl]) =>
          token === null ? null : new URL(`/invite/${token}`, appUrl).href
        )
      );

    return { friendRequestsOf, friendsOf, inviteLinkOf };
  }
);
