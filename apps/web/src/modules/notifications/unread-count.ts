import { useQueryClient } from "@tanstack/react-query";
import { useRouter } from "@tanstack/react-router";
import { useEffect } from "react";

import { api } from "#/lib/api.ts";
import { invalidateJoining } from "#/lib/invalidate.ts";
import { useNotifications } from "#/modules/notifications/notifications.ts";

const MOST_SHOWN = 9;

/** What the badge shows for `count` unread Notifications: nothing for none. */
export const unreadBadgeText = (count: number) => {
  if (count <= 0) {
    return null;
  }

  return count > MOST_SHOWN ? `${MOST_SHOWN}+` : String(count);
};

/**
 * How many of the collection's Notifications are unread, a change not yet
 * confirmed included. It reads them again on each navigation.
 */
export const useUnreadCount = () => {
  const router = useRouter();
  const client = useQueryClient();
  const { read } = useNotifications();

  useEffect(
    () =>
      router.subscribe("onResolved", () => {
        void invalidateJoining(client, api.notifications.list.key());
      }),
    [router, client]
  );

  return read.data.filter((notification) => !notification.read).length;
};
