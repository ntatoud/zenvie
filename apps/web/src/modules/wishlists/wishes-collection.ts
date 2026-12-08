import { persistedCollectionOptions } from "@tanstack/browser-db-sqlite-persistence";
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
import {
  collectionPerClient,
  localPersistence,
  markSynced,
} from "#/lib/local-database.ts";

const KeptWishSchema = Schema.Struct({
  ...OwnedWish.fields,
  addedAs: Schema.NullOr(Schema.String),
  archiveReason: Schema.NullOr(ArchiveReason),
  archivedAt: Schema.NullOr(Schema.DateTimeUtcFromDate),
  saved: Schema.Boolean,
});

/**
 * An own Wish, encoded for the copy: archiving it is a change of one row.
 * `saved` is false while its id is temporary; `addedAs` is that id once the
 * server added it, until read again.
 */
export type KeptWish = typeof KeptWishSchema.Encoded;

const encodeKept = Schema.encodeSync(KeptWishSchema);

const decodeKept = Schema.decodeSync(KeptWishSchema);

type WishFields = {
  readonly [Key in keyof typeof OwnedWish.fields]: OwnedWish[Key];
};

const ownedFields = (wish: WishFields) => ({
  contentUpdatedAt: wish.contentUpdatedAt,
  createdAt: wish.createdAt,
  id: wish.id,
  note: wish.note,
  pictureUrl: wish.pictureUrl,
  price: wish.price,
  title: wish.title,
  url: wish.url,
});

export const keptLive = (wish: WishFields) =>
  encodeKept({
    ...ownedFields(wish),
    addedAs: null,
    archiveReason: null,
    archivedAt: null,
    saved: true,
  });

export const keptUnsaved = (wish: WishFields) => ({
  ...keptLive(wish),
  saved: false,
});

export const keptArchived = (wish: ArchivedWish) =>
  encodeKept({
    ...ownedFields(wish),
    addedAs: null,
    archiveReason: wish.archiveReason,
    archivedAt: wish.archivedAt,
    saved: true,
  });

const wishesOptions = (wishlistId: string) =>
  api.wishlists.wishes.queryOptions({ input: { params: { id: wishlistId } } });

const historyOptions = (wishlistId: string) =>
  api.wishlists.history.queryOptions({ input: { params: { id: wishlistId } } });

type WishesContext = QueryFunctionContext<
  ReturnType<typeof wishesOptions>["queryKey"]
>;

const makeWishesCollection = (queryClient: QueryClient, wishlistId: string) => {
  const options = queryCollectionOptions({
    getKey: (wish: KeptWish) => wish.id,
    queryClient,
    queryFn: async (context: WishesContext) => {
      const history = historyOptions(wishlistId);

      const [live, archived] = await Promise.all([
        wishesOptions(wishlistId).queryFn(context),
        history.queryFn({ ...context, queryKey: history.queryKey }),
      ]);

      markSynced(queryClient);

      return [...live.map(keptLive), ...archived.map(keptArchived)];
    },
    queryKey: wishesOptions(wishlistId).queryKey,
  });

  const persistence = localPersistence(queryClient);

  return persistence === undefined
    ? createCollection(options)
    : createCollection(
        persistedCollectionOptions({
          ...options,
          id: `wishes:${wishlistId}`,
          initialRender: { networkTimeoutMs: 0, strategy: "network-first" },
          persistence,
        })
      );
};

export type WishesCollection = ReturnType<typeof makeWishesCollection>;

/**
 * The Wishes of one of the User's Wishlists in the browser (ADR 0019), its
 * History included, one collection per Wishlist and `QueryClient`. It reads
 * under the key of `api.wishlists.wishes`, so invalidating that key reads it
 * again. `eraseLocalCopy` drops it on a switch of User.
 */
export const wishesCollection = collectionPerClient(makeWishesCollection);

export const useWishesCollection = (wishlistId: string) =>
  wishesCollection(useQueryClient(), wishlistId);

const wishByRow = new WeakMap<KeptWish, OwnedWish | ArchivedWish>();

const makeWish = (stored: KeptWish) => {
  const kept = decodeKept(stored);

  return kept.archiveReason === null || kept.archivedAt === null
    ? new OwnedWish(ownedFields(kept))
    : new ArchivedWish({
        ...ownedFields(kept),
        archiveReason: kept.archiveReason,
        archivedAt: kept.archivedAt,
      });
};

/**
 * The Wish a row keeps, an `ArchivedWish` once archived: the same object for
 * as long as the row is unchanged.
 */
export const wishOf = (kept: KeptWish) => {
  const found = wishByRow.get(kept);

  if (found !== undefined) {
    return found;
  }

  const made = makeWish(kept);
  wishByRow.set(kept, made);

  return made;
};
