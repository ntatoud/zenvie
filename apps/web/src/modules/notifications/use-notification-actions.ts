import { useMutation } from "@tanstack/react-query";

import { m } from "@zenvie/i18n/messages";

import { api } from "#/lib/api.ts";
import { refetchingOnSettled, toastingFailure } from "#/lib/refetching.ts";

// Done or not, the list and the unread count may have changed.
const options = {
  ...toastingFailure(m.notifications_update_failed),
  ...refetchingOnSettled(api.notifications.key()),
};

/** Marking read and deleting Notifications; each refreshes the list and the count. */
export const useNotificationActions = () => ({
  markAllRead: useMutation(
    api.notifications.markAllRead.mutationOptions(options)
  ),
  markRead: useMutation(api.notifications.markRead.mutationOptions(options)),
  remove: useMutation(api.notifications.remove.mutationOptions(options)),
  removeRead: useMutation(
    api.notifications.removeRead.mutationOptions(options)
  ),
});
