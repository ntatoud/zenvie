import { sql } from "kysely";
import type { Expression } from "kysely";

import { db } from "#/modules/database/index.ts";

const updatedSinceReserved =
  sql<boolean>`wishes.content_updated_at > reservations.created_at`.as(
    "updatedSinceReserved"
  );

export const wishesWithReservation = () =>
  db
    .selectFrom("wishes")
    .leftJoin("reservations", "reservations.wishId", "wishes.id")
    .leftJoin("users", "users.id", "reservations.userId")
    .select([
      "reservations.openToSharing",
      "reservations.purchasePrice",
      "reservations.comment as reservationComment",
      "users.displayName as reserverDisplayName",
      "users.id as reserverId",
      updatedSinceReserved,
    ]);

export const reservationsOnWishlists = () =>
  db
    .selectFrom("reservations")
    .innerJoin("wishes", "wishes.id", "reservations.wishId")
    .innerJoin("wishlists", "wishlists.id", "wishes.wishlistId");

export const reserverIdOf = (wishId: string | Expression<string | null>) =>
  db
    .selectFrom("reservations")
    .select("reservations.userId")
    .where("reservations.wishId", "=", wishId);

export const deleteOwn = (
  table: "contributions" | "reservations",
  { userId, wishId }: { readonly userId: string; readonly wishId: string }
) =>
  db
    .deleteFrom(table)
    .where("wishId", "=", wishId)
    .where("userId", "=", userId)
    .returning("wishId");
