import { useMutation } from "@tanstack/react-query";

import { m } from "@zenvie/i18n/messages";

import { api } from "#/lib/api.ts";
import { optimistically } from "#/lib/optimistic-change.ts";
import { useNotificationsCollection } from "#/modules/notifications/notifications-collection.ts";

const failed = () => m.notifications_update_failed();

const markReadDrafts = (drafts: { read: boolean }[]) => {
  for (const draft of drafts) {
    draft.read = true;
  }
};

/**
 * Reads and deletes Notifications through the collection: each change shows
 * at once, and a refusal undoes it with a toast.
 */
export const useNotificationChanges = () => {
  const collection = useNotificationsCollection();

  const markRead = useMutation(api.notifications.markRead.mutationOptions());

  const markAllRead = useMutation(
    api.notifications.markAllRead.mutationOptions()
  );

  const remove = useMutation(api.notifications.remove.mutationOptions());

  const removeRead = useMutation(
    api.notifications.removeRead.mutationOptions()
  );

  const idsWhere = (read: boolean) =>
    collection.toArray.flatMap((notification) =>
      notification.read === read ? [notification.id] : []
    );

  const change = async (
    ids: readonly string[],
    show: (ids: string[]) => void,
    request: () => Promise<void>
  ) =>
    await optimistically({
      change: () => {
        if (ids.length > 0) {
          show([...ids]);
        }
      },
      failed,
      save: async () => {
        await request();
        // WARNING: a list read started before the change would land last and undo it; refetch cancels it.
        await collection.utils.refetch();
      },
    });

  const markReadOnes = (ids: string[]) => {
    collection.update(ids, markReadDrafts);
  };

  const deleteOnes = (ids: string[]) => {
    collection.delete(ids);
  };

  return {
    markAllRead: async () =>
      await change(idsWhere(false), markReadOnes, async () => {
        await markAllRead.mutateAsync({});
      }),
    markRead: async (id: string) =>
      await change([id], markReadOnes, async () => {
        await markRead.mutateAsync({ params: { id } });
      }),
    remove: async (id: string) =>
      await change([id], deleteOnes, async () => {
        await remove.mutateAsync({ params: { id } });
      }),
    removeRead: async () =>
      await change(idsWhere(true), deleteOnes, async () => {
        await removeRead.mutateAsync({});
      }),
  };
};
