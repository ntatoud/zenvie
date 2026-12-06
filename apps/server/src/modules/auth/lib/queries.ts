import { Effect, Schema } from "effect";
import { SqlSchema } from "effect/sql";
import { sql } from "kysely";

import { Role } from "@zenvie/contracts/auth/permissions";
import { executor } from "@zenvie/effect-kysely/kysely";

import { db } from "#/modules/database/index.ts";

const UserRow = Schema.Struct({
  displayName: Schema.String,
  email: Schema.String,
  handle: Schema.String,
  id: Schema.String,
});

/** The User of a Session, with their Role, as `Authenticated` reads them. */
const SignedInUserRow = Schema.Struct({
  displayName: Schema.String,
  email: Schema.String,
  handle: Schema.String,
  id: Schema.String,
  pictureHash: Schema.NullOr(Schema.String),
  role: Schema.NullOr(Role),
});

const signedInUserColumns = [
  "id",
  "displayName",
  "email",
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

/**
 * The User with `id`, if enabled: only an enabled User may hold a Session. The
 * one rule both Session lookups share.
 */
const enabledWithId = (id: string) =>
  db.selectFrom("users").where("id", "=", id).where("enabled", "=", true);

/** The queries that read the `users` table. */
const makeUserReadQueries = Effect.gen(function* makeUserReadQueries() {
  const execute = yield* executor;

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

  // Read on every request behind `Authenticated`, so a change of Role takes
  // effect on the User's next request (ADR 0003).
  const signedInUser = SqlSchema.findOneOption({
    Request: Schema.String,
    Result: SignedInUserRow,
    execute: (id) => execute(enabledWithId(id).select(signedInUserColumns)),
  });

  return {
    enabledUser,
    signedInUser: (id: string) => signedInUser(id).pipe(Effect.orDie),
    userWithEmail: (email: string) => userWithEmail(email).pipe(Effect.orDie),
    userWithHandle: (handle: string) =>
      userWithHandle(handle).pipe(Effect.orDie),
    userWithId: (id: string) => userWithId(id).pipe(Effect.orDie),
  };
});

/** The queries that write the `users` table. */
const makeUserWriteQueries = Effect.gen(function* makeUserWriteQueries() {
  const execute = yield* executor;

  // Postgres makes User ids; Sign-up asks for one before it registers.
  const newUserId = SqlSchema.findOne({
    Request: Schema.Void,
    Result: Schema.Struct({ id: Schema.String }),
    execute: () => execute(db.selectNoFrom(sql<string>`uuidv7()`.as("id"))),
  });

  // `insertUser` and `enabledUser` keep their errors: yielded's Provisioning
  // and SessionClaims log them and answer PasswordUnavailable.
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

  // Answers the User as `Authenticated` reads them, Role included.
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

  // Answers the User as `Authenticated` reads them, Role included. Keeps its
  // SqlError: another User taking the Handle first trips `users_handle_key`.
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

  // Every row that references the User goes with it (`on delete cascade`):
  // Friendships, Wishlists with their Wishes and the Reservations on them,
  // the User's own Reservations, and yielded's rows but one. A pending
  // sign-in step names its subject by text, with no key, so it goes first.
  const deleteUser = SqlSchema.void({
    Request: Schema.String,
    execute: (id) =>
      execute(db.deleteFrom("authPending").where("subjectId", "=", id)).pipe(
        Effect.andThen(execute(db.deleteFrom("users").where("id", "=", id)))
      ),
  });

  // Each User holding a Reservation on a Wish of `id`'s Wishlists, once.
  const reserversOf = SqlSchema.findAll({
    Request: Schema.String,
    Result: Schema.Struct({ userId: Schema.String }),
    execute: (id) =>
      execute(
        db
          .selectFrom("reservations")
          .innerJoin("wishes", "wishes.id", "reservations.wishId")
          .innerJoin("wishlists", "wishlists.id", "wishes.wishlistId")
          .select("reservations.userId")
          .distinct()
          .where("wishlists.ownerId", "=", id)
      ),
  });

  return {
    deleteUser: (id: string) => deleteUser(id).pipe(Effect.orDie),
    insertUser,
    newUserId: newUserId(undefined).pipe(
      Effect.map(({ id }) => id),
      Effect.orDie
    ),
    reserversOf: (id: string) =>
      reserversOf(id).pipe(
        Effect.map((rows) => rows.map(({ userId }) => userId)),
        Effect.orDie
      ),
    setDisplayName: (id: string, displayName: string) =>
      setDisplayName({ displayName, id }).pipe(Effect.orDie),
    setHandle: (id: string, handle: string) => setHandle({ handle, id }),
    setRole: (id: string, role: typeof Role.Type | null) =>
      setRole({ id, role }).pipe(Effect.orDie),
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
