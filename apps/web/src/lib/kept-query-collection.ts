import { persistedCollectionOptions } from "@tanstack/browser-db-sqlite-persistence";
import { queryCollectionOptions } from "@tanstack/query-db-collection";
import { createCollection } from "@tanstack/react-db";
import type {
  QueryClient,
  QueryFunctionContext,
  QueryKey,
} from "@tanstack/react-query";

import {
  localPersistence,
  markSynced,
  wasSynced,
} from "#/lib/local-database.ts";

/**
 * A collection read by `queryFn` under `queryKey` (ADR 0019), its rows kept
 * on the device under `id` while the client has a copy, in memory otherwise.
 * Each successful read counts as a sync of the copy. Once synced, it opens
 * from the device before the server answers, even with no row.
 */
export const keptQueryCollection = <Row extends object, Key extends QueryKey>(
  queryClient: QueryClient,
  id: string,
  {
    getKey,
    queryFn,
    queryKey,
    staleTime,
  }: {
    readonly getKey: (row: Row) => string;
    readonly queryFn: (context: QueryFunctionContext<Key>) => Promise<Row[]>;
    readonly queryKey: Key;
    /** How long a read stays fresh; the `QueryClient`'s default when left out. */
    readonly staleTime?: number | undefined;
  }
) => {
  const options = queryCollectionOptions({
    getKey,
    queryClient,
    queryFn: async (context: QueryFunctionContext<Key>) => {
      const rows = await queryFn(context);
      markSynced(queryClient, id);

      return rows;
    },
    queryKey,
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
          sync: {
            ...options.sync,
            sync: (params) => {
              if (wasSynced(queryClient, id)) {
                params.markReady();
              }

              return options.sync.sync(params);
            },
          },
        })
      );
};
