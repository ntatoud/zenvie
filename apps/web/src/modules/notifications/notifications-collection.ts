import { persistedCollectionOptions } from "@tanstack/browser-db-sqlite-persistence";
import { queryCollectionOptions } from "@tanstack/query-db-collection";
import { createCollection } from "@tanstack/react-db";
import { useQueryClient } from "@tanstack/react-query";
import type { QueryClient, QueryFunctionContext } from "@tanstack/react-query";
import { Schema } from "effect";

import { Notification } from "@zenvie/contracts/notifications/notification";

import { api } from "#/lib/api.ts";
import {
  collectionPerClient,
  localPersistence,
  markSynced,
} from "#/lib/local-database.ts";

/**
 * A Notification as the collection keeps it: encoded, a `Date` for when it
 * changed, since the copy on the device keeps plain values only.
 */
type StoredNotification = typeof Notification.Encoded;

const storedNotification = Schema.encodeSync(Notification);

const decodeStored = Schema.decodeSync(Notification);

const decoded = new WeakMap<StoredNotification, typeof Notification.Type>();

/**
 * A row of the collection as a `Notification`, decoded once per row: the
 * collection hands the same row back until it changes.
 */
export const readNotification = (stored: StoredNotification) => {
  const known = decoded.get(stored);

  if (known !== undefined) {
    return known;
  }

  const notification = decodeStored(stored);
  decoded.set(stored, notification);

  return notification;
};

const listOptions = () => api.notifications.list.queryOptions();

type ListContext = QueryFunctionContext<
  ReturnType<typeof listOptions>["queryKey"]
>;

const makeNotificationsCollection = (queryClient: QueryClient) => {
  const options = queryCollectionOptions({
    getKey: (notification: StoredNotification) => notification.id,
    queryClient,
    queryFn: async (context: ListContext) => {
      const listed = await listOptions().queryFn(context);
      markSynced(queryClient);

      return listed.map((notification) => storedNotification(notification));
    },
    queryKey: listOptions().queryKey,
    staleTime: 0,
  });

  const persistence = localPersistence(queryClient);

  return persistence === undefined
    ? createCollection(options)
    : createCollection(
        persistedCollectionOptions({
          ...options,
          id: "notifications",
          initialRender: { networkTimeoutMs: 0, strategy: "network-first" },
          persistence,
        })
      );
};

const perClient = collectionPerClient(makeNotificationsCollection);

/**
 * The User's Notifications (ADR 0019), read from `api.notifications.list`
 * under its key and kept on the device once `openLocalCopy` opened a copy.
 * Always stale: the unread count reads it again on each navigation and when
 * the window gets the focus back.
 */
export const notificationsCollection = (queryClient: QueryClient) =>
  perClient(queryClient, undefined);

export const useNotificationsCollection = () =>
  notificationsCollection(useQueryClient());
