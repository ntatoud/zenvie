import { queryCollectionOptions } from "@tanstack/query-db-collection";
import { createCollection } from "@tanstack/react-db";
import { useQueryClient } from "@tanstack/react-query";
import type { QueryClient, QueryFunctionContext } from "@tanstack/react-query";

import type { Notification } from "@zenvie/contracts/notifications/notification";

import { api } from "#/lib/api.ts";
import { collectionPerClient } from "#/lib/local-database.ts";

const listOptions = () => api.notifications.list.queryOptions();

type ListContext = QueryFunctionContext<
  ReturnType<typeof listOptions>["queryKey"]
>;

const perClient = collectionPerClient(
  (queryClient: QueryClient) =>
    createCollection(
      queryCollectionOptions({
        getKey: (notification: typeof Notification.Type) => notification.id,
        queryClient,
        queryFn: async (context: ListContext) => [
          ...(await listOptions().queryFn(context)),
        ],
        queryKey: listOptions().queryKey,
        staleTime: 0,
      })
    )
);

/**
 * The User's Notifications in the browser (ADR 0019). It reads
 * `api.notifications.list` under that query's key, so invalidating the key
 * reads it again. Always stale: the unread count reads it again on each
 * navigation and when the window gets the focus back.
 */
export const notificationsCollection = (queryClient: QueryClient) =>
  perClient(queryClient, undefined);

export const useNotificationsCollection = () =>
  notificationsCollection(useQueryClient());
