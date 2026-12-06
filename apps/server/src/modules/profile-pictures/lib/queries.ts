import { Effect, Schema } from "effect";
import { SqlSchema } from "effect/sql";

import { executor } from "@zenvie/effect-kysely/kysely";

import { db } from "#/modules/database/index.ts";

const Picture = Schema.Struct({
  bytes: Schema.Uint8Array,
  pictureHash: Schema.String,
  userId: Schema.String,
});

export const makePictureQueries = Effect.gen(function* makePictureQueries() {
  const execute = yield* executor;

  const upsertBytes = SqlSchema.void({
    Request: Picture,
    execute: ({ bytes, userId }) =>
      execute(
        db
          .insertInto("userPictures")
          .values({ bytes: Buffer.from(bytes), userId })
          .onConflict((conflict) =>
            conflict.column("userId").doUpdateSet({ bytes: Buffer.from(bytes) })
          )
      ),
  });

  const setHash = SqlSchema.void({
    Request: Picture,
    execute: ({ pictureHash, userId }) =>
      execute(
        db.updateTable("users").set({ pictureHash }).where("id", "=", userId)
      ),
  });

  const bytesOf = SqlSchema.findOneOption({
    Request: Schema.Struct({
      hash: Schema.NullOr(Schema.String),
      userId: Schema.String,
    }),
    Result: Schema.Struct({ bytes: Schema.Uint8Array }),
    execute: ({ hash, userId }) =>
      execute(
        db
          .selectFrom("userPictures")
          .innerJoin("users", "users.id", "userPictures.userId")
          .select("userPictures.bytes")
          .where("userPictures.userId", "=", userId)
          .where("users.pictureHash", hash === null ? "is not" : "=", hash)
      ),
  });

  const remove = SqlSchema.void({
    Request: Schema.String,
    execute: (userId) =>
      execute(db.deleteFrom("userPictures").where("userId", "=", userId)).pipe(
        Effect.andThen(
          execute(
            db
              .updateTable("users")
              .set({ pictureHash: null })
              .where("id", "=", userId)
          )
        )
      ),
  });

  return {
    bytesOf: (userId: string, hash: string) =>
      bytesOf({ hash, userId }).pipe(Effect.orDie),
    currentBytesOf: (userId: string) =>
      bytesOf({ hash: null, userId }).pipe(Effect.orDie),
    removePicture: (userId: string) => remove(userId).pipe(Effect.orDie),
    setPicture: (picture: typeof Picture.Type) =>
      upsertBytes(picture).pipe(Effect.andThen(setHash(picture)), Effect.orDie),
  };
});
