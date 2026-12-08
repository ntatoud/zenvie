import { useMutation } from "@tanstack/react-query";

import { m } from "@zenvie/i18n/messages";

import { api } from "#/lib/api.ts";
import { invalidateOnSuccess } from "#/lib/invalidate.ts";
import { optimistically, unlessGone } from "#/lib/optimistic-change.ts";
import { useNotificationsCollection } from "#/modules/notifications/notifications-collection.ts";

const failed = () => m.notifications_update_failed();

// WARNING: a list read still in flight would land after the confirmed change; invalidating cancels it.
const readListAgain = invalidateOnSuccess(api.notifications.list.key());

const confirmEach = async (
  ids: readonly string[],
  write: (id: string) => Promise<void>
) => {
  await Promise.all(
    ids.map(async (id) => {
      await unlessGone(write(id));
    })
  );
};

const idsWhere = (
  collection: ReturnType<typeof useNotificationsCollection>,
  read: boolean
) =>
  collection.toArray.flatMap((notification) =>
    notification.read === read ? [notification.id] : []
  );

/**
 * Reads and deletes Notifications through the collection: each change shows
 * at once, and a refusal undoes it with a toast.
 */
export const useNotificationChanges = () => {
  const collection = useNotificationsCollection();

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

  const markReadOnes = (ids: readonly string[]) => {
    if (ids.length > 0) {
      collection.update([...ids], (drafts) => {
        for (const draft of drafts) {
          draft.read = true;
        }
      });
    }
  };

  const confirmRead = async (ids: readonly string[]) => {
    await confirmEach(ids, async (id) => {
      await collection.utils.writeUpdate({ id, read: true });
    });
  };

  const deleteOnes = (ids: readonly string[]) => {
    if (ids.length > 0) {
      collection.delete([...ids]);
    }
  };

  const confirmDeleted = async (ids: readonly string[]) => {
    await confirmEach(ids, async (id) => {
      await collection.utils.writeDelete(id);
    });
  };

  return {
    markAllRead: async () => {
      const ids = idsWhere(collection, false);

      return await optimistically({
        change: () => {
          markReadOnes(ids);
        },
        failed,
        save: async () => {
          await markAllRead.mutateAsync({});
          await confirmRead(ids);
        },
      });
    },
    markRead: async (id: string) =>
      await optimistically({
        change: () => {
          markReadOnes([id]);
        },
        failed,
        save: async () => {
          await markRead.mutateAsync({ params: { id } });
          await confirmRead([id]);
        },
      }),
    remove: async (id: string) =>
      await optimistically({
        change: () => {
          deleteOnes([id]);
        },
        failed,
        save: async () => {
          await remove.mutateAsync({ params: { id } });
          await confirmDeleted([id]);
        },
      }),
    removeRead: async () => {
      const ids = idsWhere(collection, true);

      return await optimistically({
        change: () => {
          deleteOnes(ids);
        },
        failed,
        save: async () => {
          await removeRead.mutateAsync({});
          await confirmDeleted(ids);
        },
      });
    },
  };
};
