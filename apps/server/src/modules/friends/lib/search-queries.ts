import { Effect, Schema } from "effect";
import { SqlSchema } from "effect/sql";
import { sql } from "kysely";
import type { ExpressionBuilder, Kysely } from "kysely";

import { FoundUser } from "@zenvie/contracts/friends/user-search";
import { executor } from "@zenvie/effect-kysely/kysely";

import { db } from "#/modules/database/index.ts";

type Tables = typeof db extends Kysely<infer Schema> ? Schema : never;

const ACCENTED = "àáâãäåāăąçćčďèéêëēėęěìíîïīįñńňòóôõöōőŕřśšşťùúûüūůűųýÿžźż";

const UNACCENTED = ACCENTED.normalize("NFD").replaceAll(/\p{Mn}/gu, "");

const WORD_SEPARATORS = String.raw`[[:space:]'’.-]+`;

const LIKE_WILDCARDS = /[\\%_]/gu;

const escapeLike = (text: string) =>
  text.replaceAll(LIKE_WILDCARDS, (character) => `\\${character}`);

const searchableQuery = (query: string) =>
  query
    .toLowerCase()
    .normalize("NFD")
    .replaceAll(/\p{Mn}/gu, "")
    .replaceAll(/[\s'’.-]+/gu, " ")
    .trim();

const searchableName = sql<string>`' ' || regexp_replace(translate(lower(users.display_name), ${ACCENTED}, ${UNACCENTED}), ${WORD_SEPARATORS}, ' ', 'g')`;

const friendIdsOf = (userId: string) =>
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
      .selectFrom("friendships as theirs")
      .select((count) => count.fn.countAll().as("shared"))
      .where((where) =>
        where.or([
          where.and([
            where("theirs.firstUserId", "=", where.ref("users.id")),
            where("theirs.secondUserId", "in", friendIdsOf(userId)),
          ]),
          where.and([
            where("theirs.secondUserId", "=", where.ref("users.id")),
            where("theirs.firstUserId", "in", friendIdsOf(userId)),
          ]),
        ])
      );

const SearchRequest = Schema.Struct({
  limit: Schema.Int,
  query: Schema.String,
  userId: Schema.String,
});

/** The query of User search. A SqlError, or a row that does not decode, is a defect. */
export const makeSearchQueries = Effect.gen(function* makeSearchQueries() {
  const execute = yield* executor;

  const usersMatching = SqlSchema.findAll({
    Request: SearchRequest,
    Result: FoundUser,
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
            eb("users.id", "in", friendIdsOf(userId)).as("isFriend"),
          ])
          .where("users.id", "!=", userId)
          .where((eb) =>
            eb.or([
              eb("users.handle", "like", prefix),
              eb(searchableName, "like", `% ${prefix}`),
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
    usersMatching: (userId: string, query: string, limit: number) =>
      usersMatching({ limit, query: searchableQuery(query), userId }).pipe(
        Effect.orDie
      ),
  };
});
