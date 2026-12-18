import { useMutation, useQueryClient } from "@tanstack/react-query";
import type { UseMutationOptions } from "@tanstack/react-query";
import { DateTime } from "effect";

import type { ArchiveReason } from "@zenvie/contracts/wishlists/archived-wish";
import type { WishInput } from "@zenvie/contracts/wishlists/wish";
import { m } from "@zenvie/i18n/messages";
import { toast } from "@zenvie/ui/toast";

import { api } from "#/lib/api.ts";
import {
  invalidate,
  invalidateOnSuccess,
  toastingFailure,
} from "#/lib/invalidate.ts";
import {
  optimistically,
  savedAs,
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
 * with the server's id, or the refusal's `_tag` once it took it back out.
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

    return savedAs(refusal, savedId);
  };
};

/**
 * Shows the Wish's new fields at once and saves them. Resolves with the
 * Wish's id, or the refusal's `_tag` once it put the old fields back.
 */
export const useEditWish = (wishlistId: string) => {
  const { wishes } = useWishChanges(wishlistId);
  const { mutateAsync } = useMutation(api.wishlists.editWish.mutationOptions());

  return async (id: string, payload: Payload) => {
    const refusal = await settleOptimistically({
      change: () => {
        wishes.update(id, (draft) => {
          draft.contentUpdatedAt = new Date();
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

    return savedAs(refusal, id);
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
          draft.archivedAt = new Date();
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

/**
 * Copies a Wish to another of the User's Wishlists once the server answers:
 * nothing shows before, and nothing waits offline. The target's Wishes and
 * every Wish count are read again.
 */
export const useCopyWish = () => {
  const { mutate } = useMutation(
    api.wishlists.copyWish.mutationOptions({
      ...toastingFailure(() => m.wishes_copy_failed()),
      onSuccess: async (_saved, { payload }, _onMutateResult, context) => {
        await invalidate(
          context,
          api.wishlists.list.key(),
          api.wishlists.wishes.queryOptions({
            input: { params: { id: payload.wishlistId } },
          }).queryKey
        );
      },
    })
  );

  return (
    wishId: string,
    target: { readonly id: string; readonly name: string }
  ) => {
    mutate(
      { params: { id: wishId }, payload: { wishlistId: target.id } },
      {
        onSuccess: () => {
          toast.success(m.wishes_copied({ name: target.name }));
        },
      }
    );
  };
};
