import { DateTime, Effect } from "effect";
import { sql } from "kysely";
import type { Kysely, SelectQueryBuilder } from "kysely";

import type { db } from "#/modules/database/index.ts";

type Tables = typeof db extends Kysely<infer Schema> ? Schema : never;

type WishlistsQuery<Row> = SelectQueryBuilder<Tables, "wishlists", Row>;

export const todayUtc = DateTime.now.pipe(
  Effect.map(DateTime.formatIsoDateUtc)
);

const eventDate = sql.ref("wishlists.eventDate");

/** `today`, a `YYYY-MM-DD` date, as a Postgres `date`. */
const asDate = (today: string) => sql`${today}::date`;

export const isPast = (today: string) =>
  sql<boolean>`coalesce(${eventDate} < ${asDate(today)}, false)`.as("isPast");

export const inV1Order =
  (today: string) =>
  <Row>(query: WishlistsQuery<Row>): WishlistsQuery<Row> => {
    const date = asDate(today);

    return query
      .orderBy(
        sql`case when ${eventDate} >= ${date} then 0 when ${eventDate} is null then 1 else 2 end`
      )
      .orderBy(sql`case when ${eventDate} >= ${date} then ${eventDate} end`)
      .orderBy(
        sql`case when ${eventDate} < ${date} then ${eventDate} end`,
        "desc"
      )
      .orderBy("wishlists.createdAt", "desc")
      .orderBy("wishlists.id", "desc");
  };
