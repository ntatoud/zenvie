import { persistedCollectionOptions } from "@tanstack/browser-db-sqlite-persistence";
import { queryCollectionOptions } from "@tanstack/query-db-collection";
import { createCollection, useLiveQuery } from "@tanstack/react-db";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import type {
  QueryClient,
  QueryFunctionContext,
  QueryKey,
} from "@tanstack/react-query";
import { Array as Arr, Schema } from "effect";
import type { Order } from "effect";

import {
  collectionPerClient,
  localPersistence,
  markSynced,
} from "#/lib/local-database.ts";

interface Identified {
  readonly id: string;
}

interface ListOptions<Item, Key extends QueryKey> {
  readonly queryFn: (
    context: QueryFunctionContext<Key>
  ) => Promise<readonly Item[]> | readonly Item[];
  readonly queryKey: Key;
}

const rowsOf = <Item extends Identified, Stored extends Identified>(
  schema: Schema.Codec<Item, Stored>
) => {
  const decodeStored = Schema.decodeSync(schema);
  const decoded = new WeakMap<Stored, Item>();

  const read = (stored: Stored) => {
    const known = decoded.get(stored);

    if (known !== undefined) {
      return known;
    }

    const item = decodeStored(stored);
    decoded.set(stored, item);

    return item;
  };

  return { read, stored: Schema.encodeSync(schema) };
};

/**
 * A collection of what one list endpoint answers (ADR 0019), by id, one per
 * `QueryClient`, under the endpoint's query key: invalidating it reads it
 * again. Its rows are `schema`'s encoded form, kept on the device under `id`
 * once `openLocalCopy` opened a copy; `eraseLocalCopy` drops it.
 */
export const listCollection = <
  Item extends Identified,
  Stored extends Identified,
  Key extends QueryKey,
>({
  id,
  listOptions,
  schema,
  staleTime,
}: {
  readonly id: string;
  readonly listOptions: () => ListOptions<Item, Key>;
  readonly schema: Schema.Codec<Item, Stored>;
  /** How long a read stays fresh; the `QueryClient`'s default when left out. */
  readonly staleTime?: number;
}) => {
  const { read, stored } = rowsOf(schema);

  const make = (queryClient: QueryClient) => {
    const options = queryCollectionOptions({
      getKey: (row: Stored) => row.id,
      queryClient,
      queryFn: async (context: QueryFunctionContext<Key>) => {
        const listed = await listOptions().queryFn(context);
        markSynced(queryClient);

        return listed.map((item) => stored(item));
      },
      queryKey: listOptions().queryKey,
      staleTime,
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

  const perClient = collectionPerClient(make);

  const collectionOf = (queryClient: QueryClient) =>
    perClient(queryClient, undefined);

  const useCollection = () => collectionOf(useQueryClient());

  const useLiveList = (order: Order.Order<Item>) => {
    const collection = useCollection();

    const { data, isLoadingError, isReady, isSyncError } = useLiveQuery(
      () => collection
    );

    const saved = useQuery<readonly Stored[], Error, ReadonlySet<string>>({
      enabled: false,
      queryKey: listOptions().queryKey,
      select: (listed) => new Set(listed.map((row) => row.id)),
    }).data;

    const onRetry = async () => {
      await collection.reload();
    };

    const rows = data ?? [];

    return {
      onRetry,
      read: {
        data: Arr.sort(
          rows.map((row) => read(row)),
          order
        ),
        isLoadingError,
        isReady,
        isSyncError,
      },
      unsaved: new Set(
        rows.flatMap((row) => (saved?.has(row.id) === true ? [] : [row.id]))
      ),
    };
  };

  return { collectionOf, read, stored, useCollection, useLiveList };
};
