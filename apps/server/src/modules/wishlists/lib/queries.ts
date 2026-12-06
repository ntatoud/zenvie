import { Effect, Option, Schema } from "effect";
import { SqlSchema } from "effect/sql";
import { sql } from "kysely";
import type { ExpressionBuilder, Kysely } from "kysely";

import { AudienceKind } from "@zenvie/contracts/wishlists/audience";
import { ListedWishlist } from "@zenvie/contracts/wishlists/listed-wishlist";
import { Wishlist } from "@zenvie/contracts/wishlists/wishlist";
import { executor } from "@zenvie/effect-kysely/kysely";

import { audienceColumn } from "#/modules/audiences/index.ts";
import {
  countColumn,
  db,
  makeCountOf,
  makeLockUser,
} from "#/modules/database/index.ts";
import { inV1Order, isPast } from "#/modules/wishlists/lib/order.ts";

type Tables = typeof db extends Kysely<infer Schema> ? Schema : never;

// The driver reads a `date` as a Date at local midnight, which another time
// zone shifts by a day: Postgres prints it as text instead.
export const eventDateColumn = sql<
  string | null
>`to_char(event_date, 'YYYY-MM-DD')`.as("eventDate");

/**
 * How many live Wishes the Wishlist holds, neither deleted nor archived: the
 * Owner's only, a Secret Wish never counts.
 */
export const wishCountColumn = (eb: ExpressionBuilder<Tables, "wishlists">) =>
  eb
    .selectFrom("wishes")
    .select(countColumn)
    .whereRef("wishes.wishlistId", "=", "wishlists.id")
    .where("wishes.addedById", "is", null)
    .where("wishes.deletedAt", "is", null)
    .where("wishes.archivedAt", "is", null)
    .as("wishCount");

const columns = [
  "id",
  "name",
  "currency",
  "createdAt",
  eventDateColumn,
  audienceColumn,
] as const;

/** The live (not deleted) Wishlists of `ownerId`. */
export const liveWishlists = (ownerId: string) =>
  db
    .selectFrom("wishlists")
    .where("ownerId", "=", ownerId)
    .where("deletedAt", "is", null);

// `YYYY-MM-DD`, `null` to clear it; left out, the column keeps its value.
const EventDateField = Schema.optionalKey(Schema.NullOr(Schema.String));

const NewRow = Schema.Struct({
  currency: Schema.String,
  eventDate: EventDateField,
  name: Schema.String,
  ownerId: Schema.String,
});

/** What a rename, a change of currency, of event date or of Audience writes. */
export const WishlistChanges = Schema.Struct({
  audience: Schema.optionalKey(AudienceKind),
  currency: Schema.optionalKey(Schema.String),
  eventDate: EventDateField,
  name: Schema.optionalKey(Schema.String),
});

/** The Owner whose Wishlists to list, on `today`, a `YYYY-MM-DD` date. */
const OwnerOn = Schema.Struct({ ownerId: Schema.String, today: Schema.String });

const OwnedBy = Schema.Struct({ id: Schema.String, ownerId: Schema.String });

/** An update of the caller's live Wishlist `id`, or of no row. */
const liveOwned = ({ id, ownerId }: typeof OwnedBy.Type) =>
  db
    .updateTable("wishlists")
    .where("id", "=", id)
    .where("ownerId", "=", ownerId)
    .where("deletedAt", "is", null);

/** The queries that read `wishlists` and lock their Owner. */
const makeWishlistReadQueries = Effect.gen(function* makeWishlistReadQueries() {
  const execute = yield* executor;

  const listOf = SqlSchema.findAll({
    Request: OwnerOn,
    Result: ListedWishlist,
    execute: ({ ownerId, today }) =>
      execute(
        liveWishlists(ownerId)
          .select([...columns, isPast(today), wishCountColumn])
          .$call(inV1Order(today))
      ),
  });

  return {
    countOf: yield* makeCountOf(liveWishlists),
    listOf: (owner: typeof OwnerOn.Type) => listOf(owner).pipe(Effect.orDie),
    lockOwner: yield* makeLockUser,
  };
});

/** The queries that write `wishlists`, and lock one for a write. */
const makeWishlistWriteQueries = Effect.gen(
  function* makeWishlistWriteQueries() {
    const execute = yield* executor;

    const insert = SqlSchema.findOne({
      Request: NewRow,
      Result: Wishlist,
      execute: (values) =>
        execute(db.insertInto("wishlists").values(values).returning(columns)),
    });

    const update = SqlSchema.findOneOption({
      Request: Schema.Struct({
        ...OwnedBy.fields,
        changes: WishlistChanges,
      }),
      Result: Wishlist,
      execute: ({ id, ownerId, changes }) =>
        execute(
          liveOwned({ id, ownerId })
            .set({ ...changes, updatedAt: new Date() })
            .returning(columns)
        ),
    });

    // `for update`: two changes of one Wishlist's Audience run in turn.
    const lockOwned = SqlSchema.findOneOption({
      Request: OwnedBy,
      Result: Schema.Struct({ id: Schema.String }),
      execute: ({ id, ownerId }) =>
        execute(
          liveWishlists(ownerId).select("id").where("id", "=", id).forUpdate()
        ),
    });

    const softDelete = SqlSchema.findOneOption({
      Request: OwnedBy,
      Result: Schema.Struct({ id: Schema.String }),
      execute: ({ id, ownerId }) =>
        execute(
          liveOwned({ id, ownerId })
            .set({ deletedAt: new Date(), updatedAt: new Date() })
            .returning("id")
        ),
    });

    return {
      insert: (values: typeof NewRow.Type) => insert(values).pipe(Effect.orDie),
      /** Locks the caller's live Wishlist `id`: whether it is one. */
      lockOwned: (owned: typeof OwnedBy.Type) =>
        lockOwned(owned).pipe(Effect.map(Option.isSome), Effect.orDie),
      softDelete: (owned: typeof OwnedBy.Type) =>
        softDelete(owned).pipe(Effect.orDie),
      update: (
        owned: typeof OwnedBy.Type,
        changes: typeof WishlistChanges.Type
      ) => update({ ...owned, changes }).pipe(Effect.orDie),
    };
  }
);

/**
 * The queries of `wishlists`. Each one sees only live Wishlists (not deleted)
 * of the given Owner. A SqlError, or a row that does not decode, is a defect.
 */
export const makeWishlistQueries = Effect.gen(function* makeWishlistQueries() {
  return {
    ...(yield* makeWishlistReadQueries),
    ...(yield* makeWishlistWriteQueries),
  };
});
