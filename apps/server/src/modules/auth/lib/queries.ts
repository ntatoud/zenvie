import { Effect, Option, Schema } from "effect";
import { SqlSchema } from "effect/sql";
import { sql } from "kysely";

import { Role } from "@zenvie/contracts/auth/permissions";
import { executor } from "@zenvie/effect-kysely/kysely";

import { db } from "#/modules/database/index.ts";
import { makePictureUrls } from "#/modules/profile-pictures/index.ts";

const UserRow = Schema.Struct({
  displayName: Schema.String,
  email: Schema.String,
  handle: Schema.String,
  id: Schema.String,
});

const SignedInUserRow = Schema.Struct({
  displayName: Schema.String,
  email: Schema.String,
  findableByName: Schema.Boolean,
  handle: Schema.String,
  id: Schema.String,
  pictureHash: Schema.NullOr(Schema.String),
  role: Schema.NullOr(Role),
});

const signedInUserColumns = [
  "id",
  "displayName",
  "email",
  "findableByName",
  "handle",
  "pictureHash",
  "role",
] as const;

const userColumns = ["id", "email", "displayName", "handle"] as const;

const NewUser = Schema.Struct({
  authRevision: Schema.String,
  displayName: Schema.String,
  email: Schema.String,
  handle: Schema.String,
  id: Schema.String,
});

const enabledWithId = (id: string) =>
  db.selectFrom("users").where("id", "=", id).where("enabled", "=", true);

const makeUserReadQueries = Effect.gen(function* makeUserReadQueries() {
  const execute = yield* executor;
  const { withPictureUrl } = yield* makePictureUrls;

  const userWith = (column: "email" | "handle" | "id") =>
    SqlSchema.findOneOption({
      Request: Schema.String,
      Result: UserRow,
      execute: (value) =>
        execute(
          db.selectFrom("users").select(userColumns).where(column, "=", value)
        ),
    });

  const userWithEmail = userWith("email");
  const userWithHandle = userWith("handle");
  const userWithId = userWith("id");

  const enabledUser = SqlSchema.findOne({
    Request: Schema.String,
    Result: UserRow,
    execute: (id) => execute(enabledWithId(id).select(userColumns)),
  });

  const signedInUser = SqlSchema.findOneOption({
    Request: Schema.String,
    Result: SignedInUserRow,
    execute: (id) => execute(enabledWithId(id).select(signedInUserColumns)),
  });

  return {
    enabledUser,
    signedInUser: (id: string) =>
      signedInUser(id).pipe(
        Effect.map(Option.map(withPictureUrl)),
        Effect.orDie
      ),
    userWithEmail: (email: string) => userWithEmail(email).pipe(Effect.orDie),
    userWithHandle: (handle: string) =>
      userWithHandle(handle).pipe(Effect.orDie),
    userWithId: (id: string) => userWithId(id).pipe(Effect.orDie),
  };
});

const makeUserWriteQueries = Effect.gen(function* makeUserWriteQueries() {
  const execute = yield* executor;
  const { withPictureUrl } = yield* makePictureUrls;

  const newUserId = SqlSchema.findOne({
    Request: Schema.Void,
    Result: Schema.Struct({ id: Schema.String }),
    execute: () => execute(db.selectNoFrom(sql<string>`uuidv7()`.as("id"))),
  });

  const insertUser = SqlSchema.findOne({
    Request: NewUser,
    Result: Schema.Struct({ id: Schema.String }),
    execute: (user) =>
      execute(db.insertInto("users").values(user).returning("id")),
  });

  const setRole = SqlSchema.void({
    Request: Schema.Struct({ id: Schema.String, role: Schema.NullOr(Role) }),
    execute: ({ id, role }) =>
      execute(db.updateTable("users").set({ role }).where("id", "=", id)),
  });

  const setDisplayName = SqlSchema.findOne({
    Request: Schema.Struct({ displayName: Schema.String, id: Schema.String }),
    Result: SignedInUserRow,
    execute: ({ displayName, id }) =>
      execute(
        db
          .updateTable("users")
          .set({ displayName })
          .where("id", "=", id)
          .returning(signedInUserColumns)
      ),
  });

  const setHandle = SqlSchema.findOne({
    Request: Schema.Struct({ handle: Schema.String, id: Schema.String }),
    Result: SignedInUserRow,
    execute: ({ handle, id }) =>
      execute(
        db
          .updateTable("users")
          .set({ handle })
          .where("id", "=", id)
          .returning(signedInUserColumns)
      ),
  });

  const setFindableByName = SqlSchema.findOne({
    Request: Schema.Struct({
      findableByName: Schema.Boolean,
      id: Schema.String,
    }),
    Result: SignedInUserRow,
    execute: ({ findableByName, id }) =>
      execute(
        db
          .updateTable("users")
          .set({ findableByName })
          .where("id", "=", id)
          .returning(signedInUserColumns)
      ),
  });

  const deleteUser = SqlSchema.void({
    Request: Schema.String,
    execute: (id) =>
      execute(db.deleteFrom("authPending").where("subjectId", "=", id)).pipe(
        Effect.andThen(execute(db.deleteFrom("users").where("id", "=", id)))
      ),
  });

  // yielded sends a Reset email only to an email it holds as verified, and
  // Sign-up checks no inbox: Sign-up marks it verified itself (issue #350).
  const verifyEmail = SqlSchema.void({
    Request: Schema.String,
    execute: (id) =>
      execute(
        db
          .updateTable("authIdentifiers")
          .set({
            verifiedAt: sql<string>`(extract(epoch from now()) * 1000)::bigint`,
          })
          .where("subjectId", "=", id)
          .where("namespace", "=", "email")
          .where("verifiedAt", "is", null)
      ),
  });

  return {
    deleteUser: (id: string) => deleteUser(id).pipe(Effect.orDie),
    insertUser,
    newUserId: newUserId(undefined).pipe(
      Effect.map(({ id }) => id),
      Effect.orDie
    ),
    setDisplayName: (id: string, displayName: string) =>
      setDisplayName({ displayName, id }).pipe(
        Effect.map(withPictureUrl),
        Effect.orDie
      ),
    setFindableByName: (id: string, findableByName: boolean) =>
      setFindableByName({ findableByName, id }).pipe(
        Effect.map(withPictureUrl),
        Effect.orDie
      ),
    setHandle: (id: string, handle: string) =>
      setHandle({ handle, id }).pipe(Effect.map(withPictureUrl)),
    setRole: (id: string, role: typeof Role.Type | null) =>
      setRole({ id, role }).pipe(Effect.orDie),
    verifyEmail: (id: string) => verifyEmail(id).pipe(Effect.orDie),
  };
});

/**
 * The queries of the `users` table. A SqlError, or a row that does not decode,
 * is a defect.
 */
export const makeUserQueries = Effect.gen(function* makeUserQueries() {
  return {
    ...(yield* makeUserReadQueries),
    ...(yield* makeUserWriteQueries),
  };
});
