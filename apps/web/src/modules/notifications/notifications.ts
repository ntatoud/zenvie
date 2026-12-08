import { DateTime, Order } from "effect";

import type { Notification } from "@zenvie/contracts/notifications/notification";

import {
  useLiveNotifications,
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
  const { onRetry, read } = useLiveNotifications(newestFirst);
  const collection = useNotificationsCollection();

  return { onRetry, read, readAt: new Date(collection.utils.dataUpdatedAt) };
};
