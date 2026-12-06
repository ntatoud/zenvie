import { Effect, Schema } from "effect";
import { SqlSchema } from "effect/sql";

import { ExportedFriend } from "@zenvie/contracts/auth/data-export";
import { executor } from "@zenvie/effect-kysely/kysely";

import { AppUrl } from "#/env.ts";
import { db } from "#/modules/database/index.ts";
import { friendshipsWith } from "#/modules/friends/lib/queries.ts";

/** The queries of the Friends part of a Data export: Friends, Invite link. */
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

    const inviteToken = SqlSchema.findOne({
      Request: Schema.String,
      Result: Schema.Struct({ inviteToken: Schema.NullOr(Schema.String) }),
      execute: (id) =>
        execute(
          db.selectFrom("users").select("inviteToken").where("id", "=", id)
        ),
    });

    /** The User's Invite link, as they copy it; null while they have none. */
    const inviteLinkOf = (id: string) =>
      Effect.all([inviteToken(id), AppUrl]).pipe(
        Effect.map(([{ inviteToken: token }, appUrl]) =>
          token === null ? null : new URL(`/invite/${token}`, appUrl).href
        )
      );

    return { friendsOf, inviteLinkOf };
  }
);
