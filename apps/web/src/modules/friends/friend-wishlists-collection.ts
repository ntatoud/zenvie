import { persistedCollectionOptions } from "@tanstack/browser-db-sqlite-persistence";
import {
  createCollection,
  localOnlyCollectionOptions,
} from "@tanstack/react-db";
import type { Collection } from "@tanstack/react-db";
import type {
  QueryClient,
  QueryFunctionContext,
  QueryKey,
} from "@tanstack/react-query";
import { Array as Arr, Order, Schema } from "effect";

import { FriendNotFound } from "@zenvie/contracts/friends/friend";
import { HANDLE_PATTERN } from "@zenvie/contracts/users/handle";
import type {
  FriendSecretWish,
  FriendWish,
  FriendWishlistHeader,
} from "@zenvie/contracts/wishlists/friend-wishlist";
import {
  FriendWishlistList,
  OpenedFriendWishlist,
} from "@zenvie/contracts/wishlists/friend-wishlist";

import { api } from "#/lib/api.ts";
import { keptQueryCollection } from "#/lib/kept-query-collection.ts";
import { collectionPerClient, localPersistence } from "#/lib/local-database.ts";

/**
 * The Handle a URL names, lowercased as the server reads it, `null` for one
 * that cannot name a User: that one is never asked for, the same answer as
 * an unknown one.
 */
export const friendHandle = (handle: string) => {
  const lowercased = handle.toLowerCase();

  return HANDLE_PATTERN.test(lowercased) ? lowercased : null;
};

const isFriendNotFound = Schema.is(FriendNotFound);

interface Visit {
  readonly handle: string;
  readonly key: string;
  readonly ownerId: string;
  readonly wishlistId: string | null;
}

type Place = Pick<Visit, "handle" | "wishlistId">;

const visitKey = ({ handle, wishlistId }: Place) =>
  JSON.stringify([handle, wishlistId]);

const visitsPerClient = collectionPerClient(
  (queryClient: QueryClient, _key: "visits") => {
    const getKey = (visit: Visit) => visit.key;
    const persistence = localPersistence(queryClient);

    const visits: Collection<Visit, string> =
      persistence === undefined
        ? createCollection(localOnlyCollectionOptions({ getKey }))
        : createCollection(
            persistedCollectionOptions({
              getKey,
              id: "friend-wishlist-visits",
              persistence,
            })
          );

    return visits;
  }
);

const visitsOf = async (queryClient: QueryClient) => {
  const visits = visitsPerClient(queryClient, "visits");
  await visits.preload();

  return visits;
};

const noteVisit = async (
  queryClient: QueryClient,
  place: Place,
  ownerId: string | null
) => {
  const visits = await visitsOf(queryClient);
  const key = visitKey(place);
  const known = visits.get(key);

  if (ownerId === null) {
    if (known !== undefined) {
      await visits.delete(key).when("settled");
    }

    return;
  }

  if (known === undefined) {
    await visits.insert({ ...place, key, ownerId }).when("settled");
  } else if (known.ownerId !== ownerId) {
    await visits
      .update(key, (visit) => {
        visit.ownerId = ownerId;
      })
      .when("settled");
  }
};

const friendCollection = <Row extends object, Key extends QueryKey>(
  queryClient: QueryClient,
  place: Place,
  {
    getKey,
    queryKey,
    read,
  }: {
    readonly getKey: (row: Row) => string;
    readonly queryKey: Key;
    readonly read: (
      context: QueryFunctionContext<Key>
    ) => Promise<{ readonly ownerId: string; readonly rows: Row[] }>;
  }
) =>
  keptQueryCollection(queryClient, `friend:${visitKey(place)}`, {
    getKey,
    queryFn: async (context: QueryFunctionContext<Key>) => {
      try {
        const { ownerId, rows } = await read(context);
        await noteVisit(queryClient, place, ownerId);

        return rows;
      } catch (error) {
        if (!isFriendNotFound(error)) {
          throw error;
        }

        await noteVisit(queryClient, place, null);

        return [];
      }
    },
    queryKey,
  });

const BY_POSITION = Order.mapInput(
  Order.Number,
  ({ position }: { readonly position: number }) => position
);

const inServerOrder = <Row extends { readonly position: number }>(
  rows: readonly Row[]
) => Arr.sort(rows, BY_POSITION);

type Summary = (typeof FriendWishlistList.Encoded.wishlists)[number];

type FriendWishlistsRow =
  | {
      readonly key: "owner";
      readonly kind: "owner";
      readonly owner: typeof FriendWishlistList.Encoded.owner;
    }
  | {
      readonly key: string;
      readonly kind: "wishlist";
      readonly position: number;
      readonly wishlist: Summary;
    };

const encodeList = Schema.encodeSync(FriendWishlistList);

const decodeList = Schema.decodeSync(FriendWishlistList);

const friendWishlistsOptions = (handle: string) =>
  api.wishlists.friendWishlists.queryOptions({
    input: { params: { handle } },
  });

const friendsPerClient = collectionPerClient(
  (queryClient: QueryClient, handle: string) => {
    const options = friendWishlistsOptions(handle);

    return friendCollection(
      queryClient,
      { handle, wishlistId: null },
      {
        getKey: (row: FriendWishlistsRow) => row.key,
        queryKey: options.queryKey,
        read: async (context) => {
          const { owner, wishlists } = encodeList(
            await options.queryFn(context)
          );

          const rows: FriendWishlistsRow[] = [
            { key: "owner", kind: "owner", owner },
            ...wishlists.map((wishlist, position) => ({
              key: wishlist.id,
              kind: "wishlist" as const,
              position,
              wishlist,
            })),
          ];

          return { ownerId: owner.id, rows };
        },
      }
    );
  }
);

/**
 * A Friend's Wishlists in the browser (ADR 0019), read when their page opens:
 * one collection per Friend and `QueryClient`, under the key of
 * `api.wishlists.friendWishlists`. A Friend out of reach leaves no row.
 * `handle` is one `friendHandle` returned.
 */
export const friendWishlistsCollection = (
  queryClient: QueryClient,
  handle: string
) => friendsPerClient(queryClient, handle);

/** The Friend and their Wishlists the rows keep, `null` without the Friend. */
export const friendWishlistsOf = (rows: readonly FriendWishlistsRow[]) => {
  const owner = rows.find((row) => row.kind === "owner");

  if (owner === undefined) {
    return null;
  }

  const wishlists = inServerOrder(
    rows.flatMap((row) => (row.kind === "wishlist" ? [row] : []))
  );

  return decodeList({
    owner: owner.owner,
    wishlists: wishlists.map(({ wishlist }) => wishlist),
  });
};

/** A row of an opened Friend's Wishlist: its heading, a Wish, or a Secret Wish. */
export type FriendWishlistRow =
  | {
      readonly heading: typeof FriendWishlistHeader.Encoded;
      readonly key: "heading";
      readonly kind: "heading";
      readonly owner: typeof OpenedFriendWishlist.Encoded.owner;
    }
  | {
      readonly key: string;
      readonly kind: "wish";
      readonly position: number;
      readonly wish: typeof FriendWish.Encoded;
    }
  | {
      readonly key: string;
      readonly kind: "secret";
      readonly position: number;
      readonly wish: typeof FriendSecretWish.Encoded;
    };

const encodeOpened = Schema.encodeSync(OpenedFriendWishlist);

const decodeOpened = Schema.decodeSync(OpenedFriendWishlist);

const rowsOfOpened = ({
  owner,
  wishlist,
}: typeof OpenedFriendWishlist.Encoded) => {
  const { secretWishes, wishes, ...heading } = wishlist;

  const rows: FriendWishlistRow[] = [
    { heading, key: "heading", kind: "heading", owner },
    ...wishes.map((wish, position) => ({
      key: `wish:${wish.id}`,
      kind: "wish" as const,
      position,
      wish,
    })),
    ...secretWishes.map((wish, position) => ({
      key: `secret:${wish.id}`,
      kind: "secret" as const,
      position,
      wish,
    })),
  ];

  return rows;
};

interface Opened {
  readonly handle: string;
  readonly wishlistId: string;
}

const openedPerClient = collectionPerClient(
  (queryClient: QueryClient, place: Opened) => {
    const options = api.wishlists.openFriendWishlist.queryOptions({
      input: { params: { handle: place.handle, id: place.wishlistId } },
    });

    return friendCollection(queryClient, place, {
      getKey: (row: FriendWishlistRow) => row.key,
      queryKey: options.queryKey,
      read: async (context) => {
        const opened = encodeOpened(await options.queryFn(context));

        return { ownerId: opened.owner.id, rows: rowsOfOpened(opened) };
      },
    });
  },
  visitKey
);

/**
 * One of a Friend's Wishlists (ADR 0019), with the Reservations and Secret
 * Wishes the User may see: one collection per Wishlist, read when it opens,
 * under the key of `api.wishlists.openFriendWishlist`. One out of reach leaves
 * no row. `handle` is one `friendHandle` returned.
 */
export const friendWishlistCollection = (
  queryClient: QueryClient,
  handle: string,
  wishlistId: string
) => openedPerClient(queryClient, { handle, wishlistId });

const collectionAt = (queryClient: QueryClient, place: Place) =>
  place.wishlistId === null
    ? friendsPerClient(queryClient, place.handle)
    : openedPerClient(queryClient, {
        handle: place.handle,
        wishlistId: place.wishlistId,
      });

const forgetRows = async (collection: ReturnType<typeof collectionAt>) => {
  await collection.preload();
  await collection.utils.refetch({ throwOnError: false });
  const keys = [...collection.keys()];

  if (keys.length > 0) {
    await collection.utils.writeDelete(keys);
  }
};

/**
 * Forgets what the copy keeps of `friend` once they are no longer a Friend:
 * every place the User saw them on this device, their Wishlists and each one
 * opened, under any Handle they had. A page opened again, even offline, never
 * shows what the User lost access to.
 */
export const forgetFriend = async (
  queryClient: QueryClient,
  friend: { readonly handle: string; readonly id: string }
) => {
  const handle = friendHandle(friend.handle);
  const visits = await visitsOf(queryClient);

  const visited = visits.toArray.filter(
    (visit) => visit.ownerId === friend.id || visit.handle === handle
  );

  const places: Place[] =
    handle === null ? visited : [...visited, { handle, wishlistId: null }];

  await Promise.all(
    places.map(async (place) => {
      await forgetRows(collectionAt(queryClient, place));
    })
  );

  const left = visited.flatMap(({ key }) => (visits.has(key) ? [key] : []));

  if (left.length > 0) {
    await visits.delete(left).when("settled");
  }
};

const savedIds = new Map<string, string | undefined>();

/** Notes `temporaryId`, the id of a Secret Wish shown before the server added it. */
export const noteUnsaved = (temporaryId: string) => {
  savedIds.set(temporaryId, undefined);
};

export const noteSaved = (temporaryId: string, savedId: string) => {
  savedIds.set(temporaryId, savedId);
};

/** The id the server gave the Secret Wish shown under `temporaryId`, once it did. */
export const savedIdOf = (temporaryId: string) => savedIds.get(temporaryId);

/** The ids of the Secret Wishes of `rows` the server has not added yet. */
export const unsavedIdsOf = (rows: readonly FriendWishlistRow[]) =>
  new Set(
    rows.flatMap((row) =>
      row.kind === "secret" && savedIds.has(row.wish.id) ? [row.wish.id] : []
    )
  );

/** The opened Wishlist the rows keep, `null` without its heading. */
export const openedFriendWishlistOf = (rows: readonly FriendWishlistRow[]) => {
  const heading = rows.find((row) => row.kind === "heading");

  if (heading === undefined) {
    return null;
  }

  const wishes = rows.flatMap((row) => (row.kind === "wish" ? [row] : []));
  const secrets = rows.flatMap((row) => (row.kind === "secret" ? [row] : []));

  return decodeOpened({
    owner: heading.owner,
    wishlist: {
      ...heading.heading,
      secretWishes: inServerOrder(secrets).map(({ wish }) => wish),
      wishes: inServerOrder(wishes).map(({ wish }) => wish),
    },
  });
};
