import { Effect, Option, Schema } from "effect";
import type { Cause } from "effect";
import { SqlSchema } from "effect/sql";
import type { SqlError } from "effect/sql";
import { sql } from "kysely";

import { Circle, CircleNameTaken } from "@zenvie/contracts/circles/circle";
import { executor } from "@zenvie/effect-kysely/kysely";

import { db, makeCountOf, makeLockUser } from "#/modules/database/index.ts";

// `count` is a bigint, which drivers answer as a string. A correlated
// subquery, so an insert and an update return it too.
const columns = [
  "id",
  "name",
  "createdAt",
  sql<number>`(SELECT count(*)::int FROM circle_members WHERE circle_members.circle_id = circles.id)`.as(
    "friendCount"
  ),
] as const;

const OwnedBy = Schema.Struct({ id: Schema.String, ownerId: Schema.String });

const Named = Schema.Struct({ name: Schema.String, ownerId: Schema.String });

/**
 * A write that the unique key refused, as another Circle of the Owner holds
 * the name: `CircleNameTaken`. Any other error is a defect.
 */
const refusingTakenName = <A>(
  effect: Effect.Effect<
    A,
    SqlError.SqlError | Schema.SchemaError | Cause.NoSuchElementError
  >
) =>
  effect.pipe(
    Effect.catchTags({
      NoSuchElementError: Effect.die,
      SchemaError: Effect.die,
      SqlError: (error) =>
        error.reason._tag === "UniqueViolation"
          ? Effect.fail(CircleNameTaken.make({}))
          : Effect.die(error),
    })
  );

/** The queries that read `circles` and lock their Owner. */
const makeCircleReadQueries = Effect.gen(function* makeCircleReadQueries() {
  const execute = yield* executor;

  const listOf = SqlSchema.findAll({
    Request: Schema.String,
    Result: Circle,
    execute: (ownerId) =>
      execute(
        db
          .selectFrom("circles")
          .select(columns)
          .where("ownerId", "=", ownerId)
          .orderBy(sql`lower(name)`)
          .orderBy("id")
      ),
  });

  return {
    countOf: yield* makeCountOf((ownerId) =>
      db.selectFrom("circles").where("ownerId", "=", ownerId)
    ),
    listOf: (ownerId: string) => listOf(ownerId).pipe(Effect.orDie),
    lockOwner: yield* makeLockUser,
  };
});

const makeCircleWriteQueries = Effect.gen(function* makeCircleWriteQueries() {
  const execute = yield* executor;

  const insert = SqlSchema.findOne({
    Request: Named,
    Result: Circle,
    execute: (values) =>
      execute(db.insertInto("circles").values(values).returning(columns)),
  });

  const rename = SqlSchema.findOneOption({
    Request: Schema.Struct({ ...OwnedBy.fields, name: Schema.String }),
    Result: Circle,
    execute: ({ id, ownerId, name }) =>
      execute(
        db
          .updateTable("circles")
          .where("id", "=", id)
          .where("ownerId", "=", ownerId)
          .set({ name, updatedAt: new Date() })
          .returning(columns)
      ),
  });

  // Cascades to the Audiences that name the Circle: a trigger turns a Some
  // left naming nobody into Only me (ADR 0010).
  const remove = SqlSchema.findOneOption({
    Request: OwnedBy,
    Result: Schema.Struct({ id: Schema.String }),
    execute: ({ id, ownerId }) =>
      execute(
        db
          .deleteFrom("circles")
          .where("id", "=", id)
          .where("ownerId", "=", ownerId)
          .returning("id")
      ),
  });

  return {
    insert: (values: typeof Named.Type) => refusingTakenName(insert(values)),
    remove: (circle: typeof OwnedBy.Type) => remove(circle).pipe(Effect.orDie),
    /** The renamed Circle, or none when it is not the Owner's. */
    rename: (circle: typeof OwnedBy.Type, name: string) =>
      refusingTakenName(rename({ ...circle, name })),
  };
});

const Member = Schema.Struct({
  circleId: Schema.String,
  friendId: Schema.String,
});

/** The Owner's Circle with this id, if any. */
const ownedCircle = ({ id, ownerId }: typeof OwnedBy.Type) =>
  db
    .selectFrom("circles")
    .select("id")
    .where("id", "=", id)
    .where("ownerId", "=", ownerId);

/** The queries of `circle_members`, who is in which Circle. */
const makeMemberQueries = Effect.gen(function* makeMemberQueries() {
  const execute = yield* executor;

  const owned = SqlSchema.findOneOption({
    Request: OwnedBy,
    Result: Schema.Struct({ id: Schema.String }),
    execute: (circle) => execute(ownedCircle(circle)),
  });

  // `for share`: a delete of the Circle waits until the transaction that
  // read it ends, so the member's row never points at a deleted Circle.
  const held = SqlSchema.findOneOption({
    Request: OwnedBy,
    Result: Schema.Struct({ id: Schema.String }),
    execute: (circle) => execute(ownedCircle(circle).forShare()),
  });

  const friendIdsIn = SqlSchema.findAll({
    Request: Schema.String,
    Result: Schema.Struct({ friendId: Schema.String }),
    execute: (circleId) =>
      execute(
        db
          .selectFrom("circleMembers")
          .select("friendId")
          .where("circleId", "=", circleId)
      ),
  });

  const insertMember = SqlSchema.void({
    Request: Member,
    execute: (member) =>
      execute(
        db
          .insertInto("circleMembers")
          .values(member)
          .onConflict((conflict) =>
            conflict.columns(["circleId", "friendId"]).doNothing()
          )
      ),
  });

  const deleteMember = SqlSchema.void({
    Request: Member,
    execute: ({ circleId, friendId }) =>
      execute(
        db
          .deleteFrom("circleMembers")
          .where("circleId", "=", circleId)
          .where("friendId", "=", friendId)
      ),
  });

  return {
    deleteMember: (member: typeof Member.Type) =>
      deleteMember(member).pipe(Effect.orDie),
    friendIdsIn: (circleId: string) =>
      friendIdsIn(circleId).pipe(
        Effect.map((rows) => new Set(rows.map(({ friendId }) => friendId))),
        Effect.orDie
      ),
    /** Whether the Owner holds the Circle, which stays until the transaction ends. */
    holdCircle: (circle: typeof OwnedBy.Type) =>
      held(circle).pipe(Effect.map(Option.isSome), Effect.orDie),
    insertMember: (member: typeof Member.Type) =>
      insertMember(member).pipe(Effect.orDie),
    ownsCircle: (circle: typeof OwnedBy.Type) =>
      owned(circle).pipe(Effect.map(Option.isSome), Effect.orDie),
  };
});

/**
 * The queries of `circles`. Each one sees only the given Owner's Circles. A
 * SqlError, or a row that does not decode, is a defect, but the name an
 * insert or a rename takes from another Circle: `CircleNameTaken`.
 */
export const makeCircleQueries = Effect.gen(function* makeCircleQueries() {
  return {
    ...(yield* makeCircleReadQueries),
    ...(yield* makeCircleWriteQueries),
    ...(yield* makeMemberQueries),
  };
});
