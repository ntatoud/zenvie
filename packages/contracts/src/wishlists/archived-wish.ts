import { Schema } from "effect";

import { OwnedWish } from "#/wishlists/wish.ts";

export const ArchiveReason = Schema.Literals([
  "Received",
  "AlreadyHave",
  "NoLongerWanted",
]);

export const ArchiveWish = Schema.Struct({ reason: ArchiveReason });

/**
 * An archived Wish as its Owner sees it in History: an `OwnedWish` with the
 * reason and the time it was archived. Like `OwnedWish`, no Reservation field:
 * archiving a reserved Wish looks the same as archiving any other.
 */
export class ArchivedWish extends Schema.Class<
  ArchivedWish,
  { readonly brand: unique symbol }
>("ArchivedWish")({
  ...OwnedWish.fields,
  archiveReason: ArchiveReason,
  archivedAt: Schema.DateTimeUtcFromDate,
}) {}
