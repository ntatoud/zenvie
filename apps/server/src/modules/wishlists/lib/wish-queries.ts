import { Effect, Option, Schema } from "effect";
import { SqlSchema } from "effect/sql";
import { sql } from "kysely";

import {
  ArchivedWish,
  ArchiveReason,
} from "@zenvie/contracts/wishlists/archived-wish";
import { OwnedWish } from "@zenvie/contracts/wishlists/wish";
import type { WishInput } from "@zenvie/contracts/wishlists/wish";
import { executor } from "@zenvie/effect-kysely/kysely";

import { friendSees } from "#/modules/audiences/index.ts";
import { db } from "#/modules/database/index.ts";
import { makeWishPictureUrl } from "#/modules/wish-pictures/index.ts";
import {
  OwnedBy,
  deletedNow,
  makeSoftDelete,
} from "#/modules/wishlists/lib/owned.ts";
import { WishRow } from "#/modules/wishlists/lib/wish-row.ts";

export const wishColumns = [
  "id",
  "title",
  "url",
  "price",
  "note",
  "pictureHash",
  "createdAt",
  "contentUpdatedAt",
] as const;

const archivedColumns = [
  ...wishColumns,
  "archivedAt",
  "archiveReason",
] as const;

const ArchivedRow = Schema.Struct({
  ...WishRow.fields,
  archiveReason: ArchiveReason,
  archivedAt: Schema.DateTimeUtcFromDate,
});

const makeToWish = Effect.gen(function* makeToWish() {
  const withPictureUrl = yield* makeWishPictureUrl;

  return {
    toArchived: (row: typeof ArchivedRow.Type) =>
      ArchivedWish.make(withPictureUrl(row)),
    toOwned: (row: typeof WishRow.Type) => OwnedWish.make(withPictureUrl(row)),
  };
});

export const Content = Schema.Struct({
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

const ownedWishlistOf = ({ id, ownerId }: typeof OwnedBy.Type) =>
  liveWishlistsOf(ownerId).select("currency").where("id", "=", id);

const OwnedWishlist = Schema.Struct({
  currency: Schema.String,
  id: Schema.String,
});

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
  contentUpdatedAt: sql<Date>`case when (title, url, price, note) is distinct from (${content.title}::text, ${content.url}::text, ${content.price}::integer, ${content.note}::text) then now() else content_updated_at end`,
  updatedAt: new Date(),
});

const SeenBy = Schema.Struct({ id: Schema.String, userId: Schema.String });

const makeWishReadQueries = Effect.gen(function* makeWishReadQueries() {
  const execute = yield* executor;
  const { toArchived, toOwned } = yield* makeToWish;

  const ownedWishlist = SqlSchema.findOneOption({
    Request: OwnedBy,
    Result: OwnedWishlist,
    execute: (owned) => execute(ownedWishlistOf(owned)),
  });

  // WARNING: the target Wishlist before the source Wish (ADR 0022), held until the copy commits, so a delete of either waits and drops the copy's picture too.
  const copyTarget = SqlSchema.findOneOption({
    Request: OwnedBy,
    Result: OwnedWishlist,
    execute: (owned) => execute(ownedWishlistOf(owned).forShare()),
  });

  const copySource = SqlSchema.findOneOption({
    Request: SeenBy,
    Result: Schema.Struct({
      currency: Schema.String,
      pictureHash: Schema.NullOr(Schema.String),
      price: Content.fields.price,
      title: Schema.String,
      url: Content.fields.url,
      wishlistId: Schema.String,
    }),
    execute: ({ id, userId }) =>
      execute(
        db
          .selectFrom("wishes")
          .innerJoin("wishlists", "wishlists.id", "wishes.wishlistId")
          .select([
            "wishes.title",
            "wishes.url",
            "wishes.price",
            "wishes.wishlistId",
            "wishes.pictureHash",
            "wishlists.currency",
          ])
          .where("wishes.id", "=", id)
          .where("wishes.deletedAt", "is", null)
          .where("wishlists.deletedAt", "is", null)
          .where((eb) =>
            eb.or([
              eb.and([
                eb("wishlists.ownerId", "=", userId),
                eb("wishes.addedById", "is", null),
              ]),
              eb.and([
                eb("wishlists.ownerId", "!=", userId),
                eb("wishes.archivedAt", "is", null),
                friendSees(userId)(eb),
              ]),
            ])
          )
          .forShare("wishes")
      ),
  });

  const liveOf = SqlSchema.findAll({
    Request: Schema.String,
    Result: WishRow,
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
    Result: ArchivedRow,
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
      archivedOf(wishlistId).pipe(
        Effect.map((rows) => rows.map(toArchived)),
        Effect.orDie
      ),
    copySource: (seen: typeof SeenBy.Type) =>
      copySource(seen).pipe(Effect.orDie),
    copyTarget: (owned: typeof OwnedBy.Type) =>
      copyTarget(owned).pipe(Effect.orDie),
    liveOf: (wishlistId: string) =>
      liveOf(wishlistId).pipe(
        Effect.map((rows) => rows.map(toOwned)),
        Effect.orDie
      ),
    ownedWishlist: (owned: typeof OwnedBy.Type) =>
      ownedWishlist(owned).pipe(Effect.orDie),
  };
});

const makeWishWriteQueries = Effect.gen(function* makeWishWriteQueries() {
  const execute = yield* executor;
  const { toOwned } = yield* makeToWish;

  const insert = SqlSchema.findOne({
    Request: Schema.Struct({
      ...Content.fields,
      pictureHash: Schema.NullOr(Schema.String),
      wishlistId: Schema.String,
    }),
    Result: WishRow,
    execute: (values) =>
      execute(db.insertInto("wishes").values(values).returning(wishColumns)),
  });

  const update = SqlSchema.findOneOption({
    Request: Schema.Struct({ ...OwnedBy.fields, content: Content }),
    Result: WishRow,
    execute: ({ id, ownerId, content }) =>
      execute(
        liveOwned({ id, ownerId })
          .set(contentChange(content))
          .returning(wishColumns)
      ),
  });

  return {
    insert: (
      wishlistId: string,
      content: typeof WishInput.Type,
      pictureHash: string | null = null
    ) =>
      insert({ ...content, pictureHash, wishlistId }).pipe(
        Effect.map(toOwned),
        Effect.orDie
      ),
    softDelete: makeSoftDelete((owned) =>
      execute(liveOwned(owned).set(deletedNow()).returning("id"))
    ),
    update: (owned: typeof OwnedBy.Type, content: typeof WishInput.Type) =>
      update({ ...owned, content }).pipe(
        Effect.map(Option.map(toOwned)),
        Effect.orDie
      ),
  };
});

const makeWishArchiveQueries = Effect.gen(function* makeWishArchiveQueries() {
  const execute = yield* executor;
  const { toArchived, toOwned } = yield* makeToWish;

  const archive = SqlSchema.findOneOption({
    Request: Schema.Struct({ ...OwnedBy.fields, reason: ArchiveReason }),
    Result: ArchivedRow,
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
    Result: WishRow,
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
      archive({ ...owned, reason }).pipe(
        Effect.map(Option.map(toArchived)),
        Effect.orDie
      ),
    restore: (owned: typeof OwnedBy.Type) =>
      restore(owned).pipe(Effect.map(Option.map(toOwned)), Effect.orDie),
  };
});

/**
 * The queries of an Owner's live Wishes on their live Wishlists: `liveOf` not
 * archived, `archivedOf` archived, `copySource` either, or a Friend's live Wish
 * the User sees. A SqlError, or a row that does not decode, is a defect.
 */
export const makeWishQueries = Effect.gen(function* makeWishQueries() {
  return {
    ...(yield* makeWishReadQueries),
    ...(yield* makeWishWriteQueries),
    ...(yield* makeWishArchiveQueries),
  };
});
