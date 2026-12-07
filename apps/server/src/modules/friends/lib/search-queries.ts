import { Effect, Schema } from "effect";
import { SqlSchema } from "effect/sql";
import { sql } from "kysely";
import type { Expression, ExpressionBuilder, Kysely } from "kysely";

import {
  FoundUser,
  USER_SEARCH_MIN_LENGTH,
} from "@zenvie/contracts/friends/user-search";
import { executor } from "@zenvie/effect-kysely/kysely";

import { db } from "#/modules/database/index.ts";

type Tables = typeof db extends Kysely<infer Schema> ? Schema : never;

const LATIN_ACCENTED_FIRST = 0xc0;

const LATIN_ACCENTED_LAST = 0x2_4f;

const unaccented = (letter: string) =>
  letter.normalize("NFD").replaceAll(/\p{Mn}/gu, "");

const ACCENTED = Array.from(
  { length: LATIN_ACCENTED_LAST - LATIN_ACCENTED_FIRST + 1 },
  (_, index) => String.fromCodePoint(LATIN_ACCENTED_FIRST + index)
)
  .filter((letter) => /^[a-z]$/iu.test(unaccented(letter)))
  .join("");

const UNACCENTED = unaccented(ACCENTED).toLowerCase();

const SEPARATOR_CHARACTERS = "'’.-";

const WORD_SEPARATORS = String.raw`[[:space:]${SEPARATOR_CHARACTERS}]+`;

const QUERY_SEPARATORS = new RegExp(
  String.raw`[\s${SEPARATOR_CHARACTERS}]+`,
  "gu"
);

const LIKE_WILDCARDS = /[\\%_]/gu;

const escapeLike = (text: string) =>
  text.replaceAll(LIKE_WILDCARDS, (character) => `\\${character}`);

const searchableQuery = (query: string) =>
  unaccented(query.toLowerCase()).replaceAll(QUERY_SEPARATORS, " ").trim();

const searchableName = sql<string>`' ' || regexp_replace(translate(lower(users.display_name), ${ACCENTED}, ${UNACCENTED}), ${WORD_SEPARATORS}, ' ', 'g')`;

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
    usersMatching: (userId: string, query: string, limit: number) => {
      const searchable = searchableQuery(query);

      return searchable.length < USER_SEARCH_MIN_LENGTH
        ? Effect.succeed([])
        : usersMatching({ limit, query: searchable, userId }).pipe(
            Effect.orDie
          );
    },
  };
});
