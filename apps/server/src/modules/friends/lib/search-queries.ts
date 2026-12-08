import { Effect, Schema } from "effect";
import { SqlSchema } from "effect/sql";
import { sql } from "kysely";
import type { Expression, ExpressionBuilder, Kysely } from "kysely";

import {
  USER_SEARCH_MIN_LENGTH,
  UserRelation,
} from "@zenvie/contracts/friends/user-search";
import { executor } from "@zenvie/effect-kysely/kysely";

import { db } from "#/modules/database/index.ts";
import {
  ACCENTED,
  UNACCENTED,
  WORD_SEPARATORS,
  escapeLike,
  searchableQuery,
} from "#/modules/friends/lib/search-text.ts";
import { makePictureUrls } from "#/modules/profile-pictures/index.ts";

type Tables = typeof db extends Kysely<infer Schema> ? Schema : never;

const searchableName = sql<string>`' ' || regexp_replace(translate(lower(normalize(users.display_name, NFC)), ${ACCENTED}, ${UNACCENTED}), ${WORD_SEPARATORS}, ' ', 'g')`;

const friendIdsOf = (userId: string | Expression<string>) =>
  db
    .selectFrom("friendships")
    .select((eb) =>
      eb
        .case()
        .when("friendships.firstUserId", "=", userId)
        .then(eb.ref("friendships.secondUserId"))
        .else(eb.ref("friendships.firstUserId"))
        .end()
        .as("friendId")
    )
    .where((eb) =>
      eb.or([
        eb("friendships.firstUserId", "=", userId),
        eb("friendships.secondUserId", "=", userId),
      ])
    );

const sharedFriends =
  (userId: string) => (eb: ExpressionBuilder<Tables, "users">) =>
    eb
      .selectFrom(friendIdsOf(eb.ref("users.id")).as("theirs"))
      .select((count) => count.fn.countAll().as("shared"))
      .where("theirs.friendId", "in", friendIdsOf(userId));

const requestsFrom = (requesterId: string | Expression<string>) =>
  db
    .selectFrom("friendRequests")
    .select("friendRequests.recipientId")
    .where("friendRequests.requesterId", "=", requesterId);

const relationTo =
  (userId: string) => (eb: ExpressionBuilder<Tables, "users">) =>
    eb
      .case()
      .when("users.id", "in", friendIdsOf(userId))
      .then(sql.lit("friend"))
      .when("users.id", "in", requestsFrom(userId))
      .then(sql.lit("sent"))
      .when(
        eb.exists(
          requestsFrom(eb.ref("users.id"))
            .where("friendRequests.recipientId", "=", userId)
            .where("friendRequests.declinedAt", "is", null)
        )
      )
      .then(sql.lit("received"))
      .else(sql.lit("none"))
      .end();

const SearchRequest = Schema.Struct({
  limit: Schema.Int,
  query: Schema.String,
  userId: Schema.String,
});

const FoundUserRow = Schema.Struct({
  displayName: Schema.String,
  handle: Schema.String,
  id: Schema.String,
  pictureHash: Schema.NullOr(Schema.String),
  relation: UserRelation,
});

/** The query of User search. A SqlError, or a row that does not decode, is a defect. */
export const makeSearchQueries = Effect.gen(function* makeSearchQueries() {
  const execute = yield* executor;
  const { withPictureUrl } = yield* makePictureUrls;

  const usersMatching = SqlSchema.findAll({
    Request: SearchRequest,
    Result: FoundUserRow,
    execute: ({ limit, query, userId }) => {
      const prefix = `${escapeLike(query)}%`;

      return execute(
        db
          .selectFrom("users")
          .select((eb) => [
            "users.id",
            "users.displayName",
            "users.handle",
            "users.pictureHash",
            relationTo(userId)(eb).as("relation"),
          ])
          .where("users.id", "!=", userId)
          .where((eb) =>
            eb.or([
              eb("users.handle", "=", query),
              eb.and([
                eb("users.findableByName", "=", true),
                eb.or([
                  eb("users.handle", "like", prefix),
                  eb(searchableName, "like", `% ${prefix}`),
                ]),
              ]),
            ])
          )
          .orderBy(sql`users.handle = ${query}`, "desc")
          .orderBy(sharedFriends(userId), "desc")
          .orderBy(sql`lower(users.display_name)`)
          .orderBy("users.id")
          .limit(limit)
      );
    },
  });

  return {
    usersMatching: (userId: string, query: string, limit: number) => {
      const searchable = searchableQuery(query);

      return searchable.length < USER_SEARCH_MIN_LENGTH
        ? Effect.succeed([])
        : usersMatching({ limit, query: searchable, userId }).pipe(
            Effect.map((rows) => rows.map(withPictureUrl)),
            Effect.orDie
          );
    },
  };
});
