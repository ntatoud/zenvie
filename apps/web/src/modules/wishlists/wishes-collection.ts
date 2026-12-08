import { queryCollectionOptions } from "@tanstack/query-db-collection";
import { createCollection } from "@tanstack/react-db";
import { useQueryClient } from "@tanstack/react-query";
import type { QueryClient, QueryFunctionContext } from "@tanstack/react-query";
import { Schema } from "effect";

import {
  ArchiveReason,
  ArchivedWish,
} from "@zenvie/contracts/wishlists/archived-wish";
import { OwnedWish } from "@zenvie/contracts/wishlists/wish";

import { api } from "#/lib/api.ts";
import { onEraseLocalCopy } from "#/lib/local-database.ts";

const KeptWishSchema = Schema.Struct({
  ...OwnedWish.fields,
  addedAs: Schema.NullOr(Schema.String),
  archiveReason: Schema.NullOr(ArchiveReason),
  archivedAt: Schema.NullOr(Schema.DateTimeUtcFromDate),
  saved: Schema.Boolean,
});

/**
 * A Wish of the Owner as the collection keeps it: live, or archived with its
 * reason and time, so archiving or restoring it is a change of one row.
 * `saved` is false while the server has not added it: its id is temporary.
 * `addedAs` is that temporary id once the server added it, until read again.
 */
export type KeptWish = typeof KeptWishSchema.Type;

type WishFields = {
  readonly [Key in keyof typeof OwnedWish.fields]: OwnedWish[Key];
};

const ownedFields = (wish: WishFields) => ({
  contentUpdatedAt: wish.contentUpdatedAt,
  createdAt: wish.createdAt,
  id: wish.id,
  imageUrl: wish.imageUrl,
  note: wish.note,
  pictureUrl: wish.pictureUrl,
  price: wish.price,
  title: wish.title,
  url: wish.url,
});

export const keptLive = (wish: WishFields) =>
  ({
    ...ownedFields(wish),
    addedAs: null,
    archiveReason: null,
    archivedAt: null,
    saved: true,
  }) satisfies KeptWish;

export const keptUnsaved = (wish: WishFields) =>
  ({ ...keptLive(wish), saved: false }) satisfies KeptWish;

export const keptArchived = (wish: ArchivedWish) =>
  ({
    ...ownedFields(wish),
    addedAs: null,
    archiveReason: wish.archiveReason,
    archivedAt: wish.archivedAt,
    saved: true,
  }) satisfies KeptWish;

const wishesOptions = (wishlistId: string) =>
  api.wishlists.wishes.queryOptions({ input: { params: { id: wishlistId } } });

const historyOptions = (wishlistId: string) =>
  api.wishlists.history.queryOptions({ input: { params: { id: wishlistId } } });

type WishesContext = QueryFunctionContext<
  ReturnType<typeof wishesOptions>["queryKey"]
>;

const makeWishesCollection = (queryClient: QueryClient, wishlistId: string) =>
  createCollection(
    queryCollectionOptions({
      getKey: (wish: KeptWish) => wish.id,
      queryClient,
      queryFn: async (context: WishesContext) => {
        const history = historyOptions(wishlistId);

        const [live, archived] = await Promise.all([
          wishesOptions(wishlistId).queryFn(context),
          history.queryFn({ ...context, queryKey: history.queryKey }),
        ]);

        const rows: KeptWish[] = [
          ...live.map(keptLive),
          ...archived.map(keptArchived),
        ];

        return rows;
      },
      queryKey: wishesOptions(wishlistId).queryKey,
    })
  );

export type WishesCollection = ReturnType<typeof makeWishesCollection>;

const collections = new WeakMap<QueryClient, Map<string, WishesCollection>>();

/**
 * The Wishes of one of the User's Wishlists in the browser (ADR 0019), its
 * History included, one collection per Wishlist and `QueryClient`. It reads
 * under the key of `api.wishlists.wishes`, so invalidating that key reads it
 * again. `eraseLocalCopy` drops it on a switch of User.
 */
export const wishesCollection = (
  queryClient: QueryClient,
  wishlistId: string
) => {
  const kept =
    collections.get(queryClient) ?? new Map<string, WishesCollection>();

  collections.set(queryClient, kept);
  const existing = kept.get(wishlistId);

  if (existing !== undefined) {
    return existing;
  }

  const created = makeWishesCollection(queryClient, wishlistId);
  kept.set(wishlistId, created);
  onEraseLocalCopy(queryClient, async () => {
    kept.delete(wishlistId);
    await created.cleanup({ dependents: true });
  });

  return created;
};

export const useWishesCollection = (wishlistId: string) =>
  wishesCollection(useQueryClient(), wishlistId);

const memory = new WeakMap<KeptWish, OwnedWish | ArchivedWish>();

const makeWish = (kept: KeptWish) =>
  kept.archiveReason === null || kept.archivedAt === null
    ? new OwnedWish(ownedFields(kept))
    : new ArchivedWish({
        ...ownedFields(kept),
        archiveReason: kept.archiveReason,
        archivedAt: kept.archivedAt,
      });

/**
 * The Wish a row keeps, an `ArchivedWish` once archived: the same object for
 * as long as the row is unchanged.
 */
export const wishOf = (kept: KeptWish) => {
  const found = memory.get(kept);

  if (found !== undefined) {
    return found;
  }

  const made = makeWish(kept);
  memory.set(kept, made);

  return made;
};
