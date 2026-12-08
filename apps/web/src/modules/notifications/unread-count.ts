import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "@tanstack/react-router";
import { useEffect } from "react";

import { api } from "#/lib/api.ts";
import { invalidateJoining } from "#/lib/invalidate.ts";

const unreadCountOptions = api.notifications.unreadCount.queryOptions({
  staleTime: 0,
});

const MOST_SHOWN = 9;

/** What the badge shows for `count` unread Notifications: nothing for none. */
export const unreadBadgeText = (count: number) => {
  if (count <= 0) {
    return null;
  }

  return count > MOST_SHOWN ? `${MOST_SHOWN}+` : String(count);
};

export const useUnreadCount = () => {
  const router = useRouter();
  const client = useQueryClient();
  const { data } = useQuery(unreadCountOptions);

  useEffect(
    () =>
      router.subscribe("onResolved", () => {
        void invalidateJoining(client, unreadCountOptions.queryKey);
      }),
    [router, client]
  );

  return data?.count ?? 0;
};
