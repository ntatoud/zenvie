import { useMutation, useQueryClient } from "@tanstack/react-query";

import { m } from "@zenvie/i18n/messages";

import { api } from "#/lib/api.ts";
import { invalidateOnSuccess } from "#/lib/invalidate.ts";
import { optimistically, unlessGone } from "#/lib/optimistic-change.ts";
import { useNotificationsCollection } from "#/modules/notifications/notifications-collection.ts";

const failed = () => m.notifications_update_failed();

// WARNING: a list read still in flight would land after the change and undo it; invalidating cancels it.
const readListAgain = invalidateOnSuccess(api.notifications.list.key());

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
  const client = useQueryClient();

  const listKey = api.notifications.list.queryOptions().queryKey;

  const listReloadFailed = () =>
    client.getQueryState(listKey)?.status === "error";

  const markedReadOnServer = (ids: readonly string[]) => {
    const read = new Set(
      (client.getQueryData(listKey) ?? []).flatMap((notification) =>
        notification.read ? [notification.id] : []
      )
    );

    return ids.filter((id) => read.has(id));
  };

  const markRead = useMutation(
    api.notifications.markRead.mutationOptions(readListAgain)
  );

  const markAllRead = useMutation(
    api.notifications.markAllRead.mutationOptions(readListAgain)
  );

  const remove = useMutation(
    api.notifications.remove.mutationOptions(readListAgain)
  );

  const removeRead = useMutation(
    api.notifications.removeRead.mutationOptions(readListAgain)
  );

  const idsWhere = (read: boolean) =>
    collection.toArray.flatMap((notification) =>
      notification.read === read ? [notification.id] : []
    );

  const reading = {
    confirm: async (id: string) => {
      await collection.utils.writeUpdate({ id, read: true });
    },
    show: (ids: string[]) => {
      collection.update(ids, markReadDrafts);
    },
  };

  const deleting = {
    confirm: async (id: string) => {
      await collection.utils.writeDelete(id);
    },
    show: (ids: string[]) => {
      collection.delete(ids);
    },
  };

  const change = async (
    ids: readonly string[],
    kind: typeof reading,
    request: () => Promise<void>,
    confirmable?: (ids: readonly string[]) => readonly string[]
  ) =>
    await optimistically({
      change: () => {
        if (ids.length > 0) {
          kind.show([...ids]);
        }
      },
      failed,
      save: async () => {
        await request();

        if (listReloadFailed()) {
          // WARNING: the list read after the change failed; without these writes the change rolls back.
          await Promise.all(
            (confirmable === undefined ? ids : confirmable(ids)).map(
              async (id) => {
                await unlessGone(kind.confirm(id));
              }
            )
          );
        }
      },
    });

  return {
    markAllRead: async () =>
      await change(idsWhere(false), reading, async () => {
        await markAllRead.mutateAsync({});
      }),
    markRead: async (id: string) =>
      await change([id], reading, async () => {
        await markRead.mutateAsync({ params: { id } });
      }),
    remove: async (id: string) =>
      await change([id], deleting, async () => {
        await remove.mutateAsync({ params: { id } });
      }),
    removeRead: async () =>
      await change(
        idsWhere(true),
        deleting,
        async () => {
          await removeRead.mutateAsync({});
        },
        markedReadOnServer
      ),
  };
};
