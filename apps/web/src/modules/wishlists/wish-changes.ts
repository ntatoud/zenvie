import { useMutation, useQueryClient } from "@tanstack/react-query";
import type { UseMutationOptions } from "@tanstack/react-query";
import { DateTime, Option } from "effect";

import type { ArchiveReason } from "@zenvie/contracts/wishlists/archived-wish";
import type { WishInput } from "@zenvie/contracts/wishlists/wish";
import { m } from "@zenvie/i18n/messages";

import { api } from "#/lib/api.ts";
import { invalidateOnSuccess } from "#/lib/invalidate.ts";
import {
  optimistically,
  settleOptimistically,
  unlessGone,
} from "#/lib/optimistic-change.ts";
import {
  keptArchived,
  keptLive,
  keptUnsaved,
  wishesCollection,
} from "#/modules/wishlists/wishes-collection.ts";
import type { WishesCollection } from "#/modules/wishlists/wishes-collection.ts";
import { wishlistsCollection } from "#/modules/wishlists/wishlists-collection.ts";

const READ_COUNTS_AGAIN = invalidateOnSuccess(api.wishlists.list.key());

const useWishChanges = (wishlistId: string) => {
  const queryClient = useQueryClient();
  const wishes = wishesCollection(queryClient, wishlistId);
  const wishlists = wishlistsCollection(queryClient);

  const recount = (by: number) => {
    if (wishlists.has(wishlistId)) {
      wishlists.update(wishlistId, (draft) => {
        draft.wishCount += by;
      });
    }
  };

  return { recount, wishes };
};

type Payload = typeof WishInput.Type;

/**
 * Shows the new Wish at once, under a temporary id, and adds it. Resolves
 * with the server's id, or `Option.none()` once a refusal took it back out.
 */
export const useAddWish = (wishlistId: string) => {
  const { recount, wishes } = useWishChanges(wishlistId);

  const { mutateAsync } = useMutation(
    api.wishlists.addWish.mutationOptions(READ_COUNTS_AGAIN)
  );

  return async (payload: Payload) => {
    const now = DateTime.nowUnsafe();
    const unsavedId = crypto.randomUUID();
    let savedId: string | undefined;

    const refusal = await settleOptimistically({
      change: () => {
        wishes.insert(
          keptUnsaved({
            ...payload,
            contentUpdatedAt: now,
            createdAt: now,
            id: unsavedId,
            imageUrl: null,
            pictureUrl: null,
          })
        );
        recount(1);
      },
      save: async () => {
        const saved = await mutateAsync({
          params: { id: wishlistId },
          payload,
        });

        savedId = saved.id;
        await wishes.utils.writeUpsert({
          ...keptLive(saved),
          addedAs: unsavedId,
        });
      },
    });

    return Option.isNone(refusal)
      ? Option.fromUndefinedOr(savedId)
      : Option.none();
  };
};

/**
 * Shows the Wish's new fields at once and saves them. Resolves with the
 * Wish's id, or `Option.none()` once a refusal put the old fields back.
 */
export const useEditWish = (wishlistId: string) => {
  const { wishes } = useWishChanges(wishlistId);
  const { mutateAsync } = useMutation(api.wishlists.editWish.mutationOptions());

  return async (id: string, payload: Payload) => {
    const refusal = await settleOptimistically({
      change: () => {
        wishes.update(id, (draft) => {
          draft.contentUpdatedAt = DateTime.nowUnsafe();
          draft.note = payload.note;
          draft.price = payload.price;
          draft.title = payload.title;
          draft.url = payload.url;
        });
      },
      save: async () => {
        const saved = await mutateAsync({ params: { id }, payload });
        await unlessGone(wishes.utils.writeUpdate(keptLive(saved)));
      },
    });

    return Option.isNone(refusal) ? Option.some(id) : Option.none();
  };
};

const useCountedWishChange = <Variables, Saved, Failure>(
  wishlistId: string,
  options: UseMutationOptions<Saved, Failure, Variables>,
  {
    by,
    change,
    failed,
    write,
  }: {
    readonly by: number;
    readonly change: (
      wishes: WishesCollection,
      id: string,
      variables: Variables
    ) => void;
    readonly failed: () => string;
    readonly write: (
      wishes: WishesCollection,
      id: string,
      saved: Saved
    ) => Promise<void>;
  }
) => {
  const { recount, wishes } = useWishChanges(wishlistId);
  const { mutateAsync } = useMutation(options);

  return async (id: string, variables: Variables) =>
    await optimistically({
      change: () => {
        change(wishes, id, variables);
        recount(by);
      },
      failed,
      save: async () => {
        const saved = await mutateAsync(variables);
        await unlessGone(write(wishes, id, saved));
      },
    });
};

export const useDeleteWish = (wishlistId: string) => {
  const remove = useCountedWishChange(
    wishlistId,
    api.wishlists.deleteWish.mutationOptions(READ_COUNTS_AGAIN),
    {
      by: -1,
      change: (wishes, id) => {
        wishes.delete(id);
      },
      failed: () => m.wishes_delete_failed(),
      write: async (wishes, id) => {
        await wishes.utils.writeDelete(id);
      },
    }
  );

  return async (id: string) => await remove(id, { params: { id } });
};

/** Moves the Wish to History at once, with its reason, and archives it. */
export const useArchiveWish = (wishlistId: string) => {
  const archive = useCountedWishChange(
    wishlistId,
    api.wishlists.archiveWish.mutationOptions(READ_COUNTS_AGAIN),
    {
      by: -1,
      change: (wishes, id, { payload }) => {
        wishes.update(id, (draft) => {
          draft.archiveReason = payload.reason;
          draft.archivedAt = DateTime.nowUnsafe();
        });
      },
      failed: () => m.wishes_archive_failed(),
      write: async (wishes, _id, saved) => {
        await wishes.utils.writeUpdate(keptArchived(saved));
      },
    }
  );

  return async (id: string, reason: typeof ArchiveReason.Type) =>
    await archive(id, { params: { id }, payload: { reason } });
};

/** Brings the Wish back from History at once, and restores it. */
export const useRestoreWish = (wishlistId: string) => {
  const restore = useCountedWishChange(
    wishlistId,
    api.wishlists.restoreWish.mutationOptions(READ_COUNTS_AGAIN),
    {
      by: 1,
      change: (wishes, id) => {
        wishes.update(id, (draft) => {
          draft.archiveReason = null;
          draft.archivedAt = null;
        });
      },
      failed: () => m.wishes_restore_failed(),
      write: async (wishes, _id, saved) => {
        await wishes.utils.writeUpdate(keptLive(saved));
      },
    }
  );

  return async (id: string) => await restore(id, { params: { id } });
};
