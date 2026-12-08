import { Effect, Schema } from "effect";
import { SqlSchema } from "effect/sql";

import { executor } from "@zenvie/effect-kysely/kysely";

import { db } from "#/modules/database/index.ts";
import { profilePictureKey } from "#/modules/profile-pictures/index.ts";
import { wishPictureKey } from "#/modules/wish-pictures/index.ts";

const PictureRow = Schema.Struct({
  id: Schema.String,
  kind: Schema.Literals(["profile", "wish"]),
  pictureHash: Schema.String,
});

const keyOf = {
  profile: profilePictureKey,
  wish: wishPictureKey,
};

/**
 * The keys of every picture a row names: the Profile pictures on `users` and
 * the Wish pictures on `wishes`, a Wish in the trash included. A SqlError is
 * a defect.
 */
export const referencedKeys = Effect.gen(function* referencedKeys() {
  const execute = yield* executor;

  const pictures = SqlSchema.findAll({
    Request: Schema.Void,
    Result: PictureRow,
    execute: () =>
      execute(
        db
          .selectFrom("users")
          .select(["id", "pictureHash"])
          .select((eb) => eb.val("profile").as("kind"))
          .where("pictureHash", "is not", null)
          .unionAll(
            db
              .selectFrom("wishes")
              .select(["id", "pictureHash"])
              .select((eb) => eb.val("wish").as("kind"))
              .where("pictureHash", "is not", null)
          )
      ),
  });

  const rows = yield* pictures(undefined).pipe(Effect.orDie);

  return new Set(
    rows.map(({ id, kind, pictureHash }) => keyOf[kind](id, pictureHash))
  );
});
