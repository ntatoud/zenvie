import { persistedCollectionOptions } from "@tanstack/browser-db-sqlite-persistence";
import { queryCollectionOptions } from "@tanstack/query-db-collection";
import { createCollection } from "@tanstack/react-db";
import type { QueryClient, QueryFunctionContext } from "@tanstack/react-query";
import { Array as Arr, Order, Schema } from "effect";

import { FriendNotFound } from "@zenvie/contracts/friends/friend";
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

const isFriendNotFound = Schema.is(FriendNotFound);

type Owner = typeof FriendWishlistList.Encoded.owner;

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

const BY_POSITION = Order.mapInput(
  Order.Number,
  ({ position }: { readonly position: number }) => position
);

const inServerOrder = <Row extends { readonly position: number }>(
  rows: readonly Row[]
) => Arr.sort(rows, BY_POSITION);

type Summary = (typeof FriendWishlistList.Encoded.wishlists)[number];

/**
 * A row of a Friend's Wishlists: the Friend, kept even without a Wishlist, or
 * one of their Wishlists at its place in the server's order.
 */
export type FriendWishlistsRow =
  | { readonly key: "owner"; readonly kind: "owner"; readonly owner: Owner }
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

type FriendWishlistsContext = QueryFunctionContext<
  ReturnType<typeof friendWishlistsOptions>["queryKey"]
>;

const makeFriendWishlistsCollection = (
  queryClient: QueryClient,
  handle: string
) => {
  const options = queryCollectionOptions({
    getKey: (row: FriendWishlistsRow) => row.key,
    queryClient,
    queryFn: async (context: FriendWishlistsContext) => {
      const rows = await orNothingOutOfReach(async () => {
        const { owner, wishlists } = encodeList(
          await friendWishlistsOptions(handle).queryFn(context)
        );

        const read: FriendWishlistsRow[] = [
          { key: "owner", kind: "owner", owner },
          ...wishlists.map((wishlist, position) => ({
            key: wishlist.id,
            kind: "wishlist" as const,
            position,
            wishlist,
          })),
        ];

        return read;
      });

      markSynced(queryClient);

      return rows;
    },
    queryKey: friendWishlistsOptions(handle).queryKey,
  });

  const persistence = localPersistence(queryClient);

  return persistence === undefined
    ? createCollection(options)
    : createCollection(
        persistedCollectionOptions({
          ...options,
          id: `friend-wishlists:${handle}`,
          initialRender: { networkTimeoutMs: 0, strategy: "network-first" },
          persistence,
        })
      );
};

const friendsPerClient = collectionPerClient(makeFriendWishlistsCollection);

const opened = new WeakMap<QueryClient, Set<string>>();

const remember = (queryClient: QueryClient, key: string) => {
  const keys = opened.get(queryClient) ?? new Set<string>();
  keys.add(key);
  opened.set(queryClient, keys);
};

/**
 * A Friend's Wishlists in the browser (ADR 0019), read when their page opens:
 * one collection per Friend and `QueryClient`, under the key of
 * `api.wishlists.friendWishlists`. A Friend out of reach leaves no row.
 */
export const friendWishlistsCollection = (
  queryClient: QueryClient,
  handle: string
) => {
  remember(queryClient, handle);

  return friendsPerClient(queryClient, handle);
};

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

type OpenedEncoded = typeof OpenedFriendWishlist.Encoded;

type SecretWishEncoded = typeof FriendSecretWish.Encoded;

/**
 * A row of an opened Friend's Wishlist: its heading and Owner, or one of its
 * Wishes or Secret Wishes at its place in the server's order.
 */
export type FriendWishlistRow =
  | {
      readonly heading: typeof FriendWishlistHeader.Encoded;
      readonly key: "heading";
      readonly kind: "heading";
      readonly owner: OpenedEncoded["owner"];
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
      readonly wish: SecretWishEncoded;
    };

const encodeOpened = Schema.encodeSync(OpenedFriendWishlist);

const decodeOpened = Schema.decodeSync(OpenedFriendWishlist);

const openedOptions = (handle: string, wishlistId: string) =>
  api.wishlists.openFriendWishlist.queryOptions({
    input: { params: { handle, id: wishlistId } },
  });

type OpenedContext = QueryFunctionContext<
  ReturnType<typeof openedOptions>["queryKey"]
>;

const rowsOfOpened = ({ owner, wishlist }: OpenedEncoded) => {
  const { secretWishes, wishes, ...heading } = wishlist;

  return [
    { heading, key: "heading", kind: "heading", owner } as const,
    ...wishes.map(
      (wish, position) =>
        ({ key: `wish:${wish.id}`, kind: "wish", position, wish }) as const
    ),
    ...secretWishes.map(
      (wish, position) =>
        ({ key: `secret:${wish.id}`, kind: "secret", position, wish }) as const
    ),
  ];
};

const TARGET_SEPARATOR = "/";

const makeFriendWishlistCollection = (
  queryClient: QueryClient,
  target: string
) => {
  const [handle = "", wishlistId = ""] = target.split(TARGET_SEPARATOR);
  const options = openedOptions(handle, wishlistId);

  const collectionOptions = queryCollectionOptions({
    getKey: (row: FriendWishlistRow) => row.key,
    queryClient,
    queryFn: async (context: OpenedContext) => {
      const rows = await orNothingOutOfReach(async () =>
        rowsOfOpened(encodeOpened(await options.queryFn(context)))
      );

      markSynced(queryClient);

      return rows;
    },
    queryKey: options.queryKey,
  });

  const persistence = localPersistence(queryClient);

  return persistence === undefined
    ? createCollection(collectionOptions)
    : createCollection(
        persistedCollectionOptions({
          ...collectionOptions,
          id: `friend-wishlist:${target}`,
          initialRender: { networkTimeoutMs: 0, strategy: "network-first" },
          persistence,
        })
      );
};

const openedPerClient = collectionPerClient(makeFriendWishlistCollection);

/**
 * One of a Friend's Wishlists in the browser (ADR 0019), its Wishes and the
 * Reservations and Secret Wishes the User may see, read when it opens: one
 * collection per Wishlist and `QueryClient`, under the key of
 * `api.wishlists.openFriendWishlist`. One out of reach leaves no row.
 */
export const friendWishlistCollection = (
  queryClient: QueryClient,
  handle: string,
  wishlistId: string
) => {
  const target = `${handle}${TARGET_SEPARATOR}${wishlistId}`;
  remember(queryClient, target);

  return openedPerClient(queryClient, target);
};

const forgetAll = async (
  collection:
    | ReturnType<typeof friendsPerClient>
    | ReturnType<typeof openedPerClient>
) => {
  if (collection.isReady()) {
    await collection.utils.writeDelete([...collection.keys()]);
  }
};

/**
 * Forgets what this client keeps of `handle` once they are no longer a
 * Friend, so a page opened again never shows what the User lost access to.
 */
export const forgetFriend = async (
  queryClient: QueryClient,
  handle: string
) => {
  const keys = [...(opened.get(queryClient) ?? [])];

  const targets = keys.filter((key) =>
    key.startsWith(`${handle}${TARGET_SEPARATOR}`)
  );

  await Promise.all([
    ...(keys.includes(handle)
      ? [forgetAll(friendsPerClient(queryClient, handle))]
      : []),
    ...targets.map(async (target) => {
      await forgetAll(openedPerClient(queryClient, target));
    }),
  ]);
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
