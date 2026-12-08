import { Notification } from "@zenvie/contracts/notifications/notification";

import { api } from "#/lib/api.ts";
import { listCollection } from "#/lib/list-collection.ts";

/**
 * The User's Notifications (ADR 0019). Always stale: the unread count reads
 * them again on each navigation and when the window gets the focus back.
 */
export const {
  collectionOf: notificationsCollection,
  useCollection: useNotificationsCollection,
  useLiveList: useLiveNotifications,
} = listCollection({
  id: "notifications",
  listOptions: () => api.notifications.list.queryOptions(),
  schema: Notification,
  staleTime: 0,
});
