import { sql } from "kysely";
import type { Expression } from "kysely";

import { db } from "#/modules/database/index.ts";

/**
 * "Updated since you reserved it": the Owner changed the Wish's content after
 * the Reservation was made. Null without a Reservation. The one place the
 * rule lives, for Reserved and a Friend's Wishlist alike.
 */
export const updatedSinceReserved =
  sql<boolean>`wishes.content_updated_at > reservations.created_at`.as(
    "updatedSinceReserved"
  );

/**
 * Every Wish, deleted and archived ones included, with its Reservation and
 * who holds it: select its columns and narrow it with a `where`.
 */
export const wishesWithReservation = () =>
  db
    .selectFrom("wishes")
    .leftJoin("reservations", "reservations.wishId", "wishes.id")
    .leftJoin("users", "users.id", "reservations.userId")
    .select([
      "reservations.comment as reservationComment",
      "users.displayName as reserverDisplayName",
      "users.id as reserverId",
      updatedSinceReserved,
    ]);

/** The id of the User who holds the Reservation of `wishId`: no row without one. */
export const reserverIdOf = (wishId: Expression<string | null>) =>
  db
    .selectFrom("reservations")
    .select("reservations.userId")
    .where("reservations.wishId", "=", wishId);
