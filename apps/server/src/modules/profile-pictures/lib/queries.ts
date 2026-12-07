import { Effect, Option, Schema } from "effect";
import { SqlSchema } from "effect/sql";

import { executor } from "@zenvie/effect-kysely/kysely";

import { db, makeLockUser } from "#/modules/database/index.ts";

const PictureHashRow = Schema.Struct({
  pictureHash: Schema.NullOr(Schema.String),
});

export const makePictureQueries = Effect.gen(function* makePictureQueries() {
  const execute = yield* executor;

  const hashOf = SqlSchema.findOneOption({
    Request: Schema.String,
    Result: PictureHashRow,
    execute: (userId) =>
      execute(
        db.selectFrom("users").select("pictureHash").where("id", "=", userId)
      ),
  });

  const setHash = SqlSchema.void({
    Request: Schema.Struct({
      pictureHash: Schema.NullOr(Schema.String),
      userId: Schema.String,
    }),
    execute: ({ pictureHash, userId }) =>
      execute(
        db.updateTable("users").set({ pictureHash }).where("id", "=", userId)
      ),
  });

  return {
    hashOf: (userId: string) =>
      hashOf(userId).pipe(
        Effect.map(
          Option.flatMap(({ pictureHash }) => Option.fromNullOr(pictureHash))
        ),
        Effect.orDie
      ),
    lockUser: yield* makeLockUser,
    setHash: (userId: string, pictureHash: string | null) =>
      setHash({ pictureHash, userId }).pipe(Effect.orDie),
  };
});
