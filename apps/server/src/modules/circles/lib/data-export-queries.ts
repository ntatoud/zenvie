import { Effect, Schema } from "effect";
import { SqlSchema } from "effect/sql";

import { ExportedFriendName } from "@zenvie/contracts/auth/data-export";
import type { ExportedCircle } from "@zenvie/contracts/auth/data-export";
import { executor } from "@zenvie/effect-kysely/kysely";

import { db, groupBy } from "#/modules/database/index.ts";

const CircleRow = Schema.Struct({ id: Schema.String, name: Schema.String });

const MemberRow = Schema.Struct({
  ...ExportedFriendName.fields,
  groupId: Schema.String,
});

/** The queries of the Circles part of a Data export. */
export const makeCircleExportQueries = Effect.gen(
  function* makeCircleExportQueries() {
    const execute = yield* executor;

    const circles = SqlSchema.findAll({
      Request: Schema.String,
      Result: CircleRow,
      execute: (ownerId) =>
        execute(
          db
            .selectFrom("circles")
            .select(["id", "name"])
            .where("ownerId", "=", ownerId)
            .orderBy("name")
            .orderBy("id")
        ),
    });

    const members = SqlSchema.findAll({
      Request: Schema.String,
      Result: MemberRow,
      execute: (ownerId) =>
        execute(
          db
            .selectFrom("circleMembers")
            .innerJoin("circles", "circles.id", "circleMembers.circleId")
            .innerJoin("users", "users.id", "circleMembers.friendId")
            .where("circles.ownerId", "=", ownerId)
            .select([
              "circles.id as groupId",
              "users.handle",
              "users.displayName",
            ])
            .orderBy("users.handle")
        ),
    });

    /** The User's Circles by name, each with its members by Handle. */
    const circlesOf = Effect.fn("DataExport.circlesOf")(function* circlesOf(
      ownerId: string
    ) {
      const [circleRows, memberRows] = yield* Effect.all([
        circles(ownerId),
        members(ownerId),
      ]);

      const membersOf = groupBy(memberRows, ({ displayName, handle }) =>
        ExportedFriendName.make({ displayName, handle })
      );

      return circleRows.map(({ id, name }): typeof ExportedCircle.Type => ({
        members: membersOf(id),
        name,
      }));
    });

    return { circlesOf };
  }
);
