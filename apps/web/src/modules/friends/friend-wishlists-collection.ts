import { persistedCollectionOptions } from "@tanstack/browser-db-sqlite-persistence";
import { queryCollectionOptions } from "@tanstack/query-db-collection";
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
import {
  collectionPerClient,
  localPersistence,
  markSynced,
} from "#/lib/local-database.ts";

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

const orNothingOutOfReach = async <Row>(read: () => Promise<Row[]>) => {
  try {
    return await read();
  } catch (error) {
    if (isFriendNotFound(error)) {
      return [];
    }

    throw error;
  }
};

const keptQueryCollection = <Row extends object, Key extends QueryKey>(
  queryClient: QueryClient,
  id: string,
  {
    getKey,
    queryFn,
    queryKey,
  }: {
    readonly getKey: (row: Row) => string;
    readonly queryFn: (context: QueryFunctionContext<Key>) => Promise<Row[]>;
    readonly queryKey: Key;
  }
) => {
  const options = queryCollectionOptions({
    getKey,
    queryClient,
    queryFn: async (context: QueryFunctionContext<Key>) => {
      const rows = await orNothingOutOfReach(
        async () => await queryFn(context)
      );

      markSynced(queryClient);

      return rows;
    },
    queryKey,
  });

  const persistence = localPersistence(queryClient);

  return persistence === undefined
    ? createCollection(options)
    : createCollection(
        persistedCollectionOptions({
          ...options,
          id,
          initialRender: { networkTimeoutMs: 0, strategy: "network-first" },
          persistence,
        })
      );
};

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

    return keptQueryCollection(queryClient, `friend-wishlists:${handle}`, {
      getKey: (row: FriendWishlistsRow) => row.key,
      queryFn: async (context) => {
        const { owner, wishlists } = encodeList(await options.queryFn(context));

        const rows: FriendWishlistsRow[] = [
          { key: "owner", kind: "owner", owner },
          ...wishlists.map((wishlist, position) => ({
            key: wishlist.id,
            kind: "wishlist" as const,
            position,
            wishlist,
          })),
        ];

        return rows;
      },
      queryKey: options.queryKey,
    });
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

interface Visit {
  readonly handle: string;
  readonly key: string;
  readonly wishlistId: string;
}

const visitKey = ({
  handle,
  wishlistId,
}: Pick<Visit, "handle" | "wishlistId">) =>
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
  target: Pick<Visit, "handle" | "wishlistId">,
  found: boolean
) => {
  const visits = await visitsOf(queryClient);
  const key = visitKey(target);

  if (found && !visits.has(key)) {
    await visits.insert({ ...target, key }).when("settled");
  }

  if (!found && visits.has(key)) {
    await visits.delete(key).when("settled");
  }
};

type FriendWishlistRow =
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

const openedPerClient = collectionPerClient(
  (queryClient: QueryClient, target: Pick<Visit, "handle" | "wishlistId">) => {
    const options = api.wishlists.openFriendWishlist.queryOptions({
      input: { params: { handle: target.handle, id: target.wishlistId } },
    });

    return keptQueryCollection(
      queryClient,
      `friend-wishlist:${visitKey(target)}`,
      {
        getKey: (row: FriendWishlistRow) => row.key,
        queryFn: async (context) => {
          try {
            const rows = rowsOfOpened(
              encodeOpened(await options.queryFn(context))
            );

            await noteVisit(queryClient, target, true);

            return rows;
          } catch (error) {
            if (isFriendNotFound(error)) {
              await noteVisit(queryClient, target, false);
            }

            throw error;
          }
        },
        queryKey: options.queryKey,
      }
    );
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

const forgetRows = async (
  collection:
    | ReturnType<typeof friendsPerClient>
    | ReturnType<typeof openedPerClient>
) => {
  await collection.preload();
  await collection.utils.refetch({ throwOnError: false });
  const keys = [...collection.keys()];

  if (keys.length > 0) {
    await collection.utils.writeDelete(keys);
  }
};

/**
 * Forgets what the copy keeps of `handle` once they are no longer a Friend,
 * their Wishlists and each one the User opened on this device, so a page
 * opened again, even offline, never shows what the User lost access to.
 */
export const forgetFriend = async (
  queryClient: QueryClient,
  handle: string
) => {
  const friend = friendHandle(handle);

  if (friend === null) {
    return;
  }

  const visits = await visitsOf(queryClient);
  const visited = visits.toArray.filter((visit) => visit.handle === friend);

  await Promise.all([
    forgetRows(friendsPerClient(queryClient, friend)),
    ...visited.map(async (visit) => {
      await forgetRows(openedPerClient(queryClient, visit));
    }),
  ]);

  const left = visited.flatMap(({ key }) => (visits.has(key) ? [key] : []));

  if (left.length > 0) {
    await visits.delete(left).when("settled");
  }
};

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
