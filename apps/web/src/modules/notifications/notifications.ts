import { useLiveQuery } from "@tanstack/react-db";
import { Array as Arr, DateTime, Order } from "effect";

import type { Notification } from "@zenvie/contracts/notifications/notification";

import type { LiveRead } from "#/modules/app/query-states.tsx";
import {
  readNotification,
  useNotificationsCollection,
} from "#/modules/notifications/notifications-collection.ts";

type AnyNotification = typeof Notification.Type;

const newestFirst = Order.make<AnyNotification>(
  (left, right) =>
    Order.Number(
      DateTime.toEpochMillis(right.updatedAt),
      DateTime.toEpochMillis(left.updatedAt)
    ) || Order.String(right.id, left.id)
);

/**
 * The User's Notifications from the collection, newest first, a change not
 * yet confirmed included; when they were last read; and how to read them
 * again.
 */
export const useNotifications = () => {
  const collection = useNotificationsCollection();

  const { data, isLoadingError, isReady, isSyncError } = useLiveQuery(
    () => collection
  );

  const read: LiveRead<readonly AnyNotification[]> = {
    data: Arr.sort(
      (data ?? []).map((stored) => readNotification(stored)),
      newestFirst
    ),
    isLoadingError,
    isReady,
    isSyncError,
  };

  const onRetry = async () => {
    await collection.reload();
  };

  return { onRetry, read, readAt: new Date(collection.utils.dataUpdatedAt) };
};
