import { Effect } from "effect";
import { sql } from "kysely";

import { executor, postgres } from "@zenvie/effect-kysely/kysely";

const { schema } = postgres();

/**
 * `reservations.purchase_price`: what the User who reserved says the gift
 * costs, in minor units of the Wishlist's currency, or none.
 */
export const addPurchasePrice = Effect.gen(function* addPurchasePrice() {
  const execute = yield* executor;

  yield* execute(
    schema
      .alterTable("reservations")
      .addColumn("purchase_price", "integer", (column) =>
        column.check(sql`purchase_price >= 0`)
      )
  );
});
