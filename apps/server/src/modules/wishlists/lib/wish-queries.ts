import { Effect, Schema } from "effect";
import { SqlSchema } from "effect/sql";
import { sql } from "kysely";

import {
  ArchivedWish,
  ArchiveReason,
} from "@zenvie/contracts/wishlists/archived-wish";
import { OwnedWish } from "@zenvie/contracts/wishlists/wish";
import type { WishInput } from "@zenvie/contracts/wishlists/wish";
import { executor } from "@zenvie/effect-kysely/kysely";

import { db } from "#/modules/database/index.ts";

export const wishColumns = [
  "id",
  "title",
  "url",
  "imageUrl",
  "price",
  "note",
  "createdAt",
  "contentUpdatedAt",
] as const;

const archivedColumns = [
  ...wishColumns,
  "archivedAt",
  "archiveReason",
] as const;

export const Content = Schema.Struct({
  imageUrl: Schema.NullOr(Schema.String),
  note: Schema.NullOr(Schema.String),
  price: Schema.NullOr(Schema.Finite),
  title: Schema.String,
  url: Schema.NullOr(Schema.String),
});

const liveWishlistsOf = (ownerId: string) =>
  db
    .selectFrom("wishlists")
    .select("id")
    .where("ownerId", "=", ownerId)
    .where("deletedAt", "is", null);

const OwnedBy = Schema.Struct({ id: Schema.String, ownerId: Schema.String });

const ownersWishes = () =>
  db.selectFrom("wishes").where("addedById", "is", null);

const liveOwned = ({ id, ownerId }: typeof OwnedBy.Type) =>
  db
    .updateTable("wishes")
    .where("id", "=", id)
    .where("addedById", "is", null)
    .where("deletedAt", "is", null)
    .where("wishlistId", "in", liveWishlistsOf(ownerId));

export const contentChange = (content: typeof Content.Type) => ({
  ...content,
  contentUpdatedAt: sql<Date>`case when (title, url, image_url, price, note) is distinct from (${content.title}::text, ${content.url}::text, ${content.imageUrl}::text, ${content.price}::integer, ${content.note}::text) then now() else content_updated_at end`,
  updatedAt: new Date(),
});

const makeWishReadQueries = Effect.gen(function* makeWishReadQueries() {
  const execute = yield* executor;

  const ownedWishlist = SqlSchema.findOneOption({
    Request: OwnedBy,
    Result: Schema.Struct({ id: Schema.String }),
    execute: ({ id, ownerId }) =>
      execute(liveWishlistsOf(ownerId).where("id", "=", id)),
  });

  const liveOf = SqlSchema.findAll({
    Request: Schema.String,
    Result: OwnedWish,
    execute: (wishlistId) =>
      execute(
        ownersWishes()
          .select(wishColumns)
          .where("wishlistId", "=", wishlistId)
          .where("deletedAt", "is", null)
          .where("archivedAt", "is", null)
          .orderBy("createdAt", "desc")
          .orderBy("id", "desc")
      ),
  });

  const archivedOf = SqlSchema.findAll({
    Request: Schema.String,
    Result: ArchivedWish,
    execute: (wishlistId) =>
      execute(
        ownersWishes()
          .select(archivedColumns)
          .where("wishlistId", "=", wishlistId)
          .where("deletedAt", "is", null)
          .where("archivedAt", "is not", null)
          .orderBy("archivedAt", "desc")
          .orderBy("id", "desc")
      ),
  });

  return {
    archivedOf: (wishlistId: string) =>
      archivedOf(wishlistId).pipe(Effect.orDie),
    liveOf: (wishlistId: string) => liveOf(wishlistId).pipe(Effect.orDie),
    ownedWishlist: (owned: typeof OwnedBy.Type) =>
      ownedWishlist(owned).pipe(Effect.orDie),
  };
});

const makeWishWriteQueries = Effect.gen(function* makeWishWriteQueries() {
  const execute = yield* executor;

  const insert = SqlSchema.findOne({
    Request: Schema.Struct({ ...Content.fields, wishlistId: Schema.String }),
    Result: OwnedWish,
    execute: (values) =>
      execute(db.insertInto("wishes").values(values).returning(wishColumns)),
  });

  const update = SqlSchema.findOneOption({
    Request: Schema.Struct({ ...OwnedBy.fields, content: Content }),
    Result: OwnedWish,
    execute: ({ id, ownerId, content }) =>
      execute(
        liveOwned({ id, ownerId })
          .set(contentChange(content))
          .returning(wishColumns)
      ),
  });

  // fallow-ignore-start code-duplication -- the softDelete of queries.ts on another table: a helper generic over both would need a cast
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
  // fallow-ignore-end code-duplication

  return {
    insert: (wishlistId: string, content: typeof WishInput.Type) =>
      insert({ ...content, wishlistId }).pipe(Effect.orDie),
    softDelete: (owned: typeof OwnedBy.Type) =>
      softDelete(owned).pipe(Effect.orDie),
    update: (owned: typeof OwnedBy.Type, content: typeof WishInput.Type) =>
      update({ ...owned, content }).pipe(Effect.orDie),
  };
});

const makeWishArchiveQueries = Effect.gen(function* makeWishArchiveQueries() {
  const execute = yield* executor;

  const archive = SqlSchema.findOneOption({
    Request: Schema.Struct({ ...OwnedBy.fields, reason: ArchiveReason }),
    Result: ArchivedWish,
    execute: ({ id, ownerId, reason }) =>
      execute(
        liveOwned({ id, ownerId })
          .where("archivedAt", "is", null)
          .set({
            archiveReason: reason,
            archivedAt: new Date(),
            updatedAt: new Date(),
          })
          .returning(archivedColumns)
      ),
  });

  const restore = SqlSchema.findOneOption({
    Request: OwnedBy,
    Result: OwnedWish,
    execute: ({ id, ownerId }) =>
      execute(
        liveOwned({ id, ownerId })
          .where("archivedAt", "is not", null)
          .set({ archiveReason: null, archivedAt: null, updatedAt: new Date() })
          .returning(wishColumns)
      ),
  });

  return {
    archive: (owned: typeof OwnedBy.Type, reason: typeof ArchiveReason.Type) =>
      archive({ ...owned, reason }).pipe(Effect.orDie),
    restore: (owned: typeof OwnedBy.Type) => restore(owned).pipe(Effect.orDie),
  };
});

/**
 * The queries of the Wishes of an Owner. Each one sees only live Wishes (not
 * deleted) on live Wishlists of the given Owner; `liveOf` only those not
 * archived, `archivedOf` only the archived ones. A SqlError, or a row that
 * does not decode, is a defect.
 */
export const makeWishQueries = Effect.gen(function* makeWishQueries() {
  return {
    ...(yield* makeWishReadQueries),
    ...(yield* makeWishWriteQueries),
    ...(yield* makeWishArchiveQueries),
  };
});
