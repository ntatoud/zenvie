import { Effect } from "effect";
import { sql } from "kysely";

import { executor, postgres } from "@zenvie/effect-kysely/kysely";

const { schema } = postgres();

/**
 * A kind and a subject id, never text: the reader's Language words it at render.
 * An unread one of the same kind and subject is updated in place (the partial
 * unique index); read ones never change, so they may repeat.
 */
export const createNotifications = Effect.gen(function* createNotifications() {
  const execute = yield* executor;

  yield* execute(
    schema
      .createTable("notifications")
      .addColumn("id", "uuid", (column) =>
        column.primaryKey().defaultTo(sql`uuidv7()`)
      )
      .addColumn("user_id", "uuid", (column) =>
        column.notNull().references("users.id").onDelete("cascade")
      )
      .addColumn("kind", "text", (column) => column.notNull())
      .addColumn("subject_id", "uuid", (column) => column.notNull())
      .addColumn("read_at", "timestamptz")
      .addColumn("updated_at", "timestamptz", (column) =>
        column.notNull().defaultTo(sql`now()`)
      )
  );

  yield* execute(
    schema
      .createIndex("notifications_unread_subject")
      .on("notifications")
      .columns(["user_id", "kind", "subject_id"])
      .unique()
      .where(sql.ref("read_at"), "is", null)
  );

  yield* execute(
    schema
      .createIndex("notifications_user_id_updated_at")
      .on("notifications")
      .columns(["user_id", "updated_at"])
  );
});
