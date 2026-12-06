import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "@tanstack/react-router";
import { useEffect } from "react";

import { api } from "#/lib/api.ts";

// Always stale: focusing the window reads it again.
const unreadCountOptions = api.notifications.unreadCount.queryOptions({
  staleTime: 0,
});

const MOST_SHOWN = 9;

/** What the badge shows for `count` unread Notifications: nothing for none. */
export const unreadBadgeText = (count: number): string | null => {
  if (count <= 0) {
    return null;
  }

  return count > MOST_SHOWN ? `${MOST_SHOWN}+` : String(count);
};

export const useUnreadCount = (): number => {
  const router = useRouter();
  const client = useQueryClient();
  const { data } = useQuery(unreadCountOptions);

  // Navigating is outside React: the router tells, and the count follows.
  // The bell and the tab both listen, and share one request.
  useEffect(
    () =>
      router.subscribe("onResolved", () => {
        void client.invalidateQueries(
          { queryKey: unreadCountOptions.queryKey },
          { cancelRefetch: false }
        );
      }),
    [router, client]
  );

  return data?.count ?? 0;
};
