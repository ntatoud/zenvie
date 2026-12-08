import { useMutation, useQueryClient } from "@tanstack/react-query";
import { DateTime, Option } from "effect";

import type { ArchiveReason } from "@zenvie/contracts/wishlists/archived-wish";
import type { WishInput } from "@zenvie/contracts/wishlists/wish";
import { m } from "@zenvie/i18n/messages";

import { api } from "#/lib/api.ts";
import {
  optimistically,
  settleOptimistically,
  unlessGone,
} from "#/lib/optimistic-change.ts";
import {
  keptArchived,
  keptLive,
  wishesCollection,
} from "#/modules/wishlists/wishes-collection.ts";
import { wishlistsCollection } from "#/modules/wishlists/wishlists-collection.ts";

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

  const readCountsAgain = async () => {
    await queryClient.invalidateQueries({
      queryKey: api.wishlists.list.key(),
    });
  };

  return { readCountsAgain, recount, wishes };
};

type Payload = typeof WishInput.Type;

/**
 * Shows the new Wish at once, under a temporary id, and adds it. Resolves
 * with the server's id, or `Option.none()` once a refusal took it back out.
 */
export const useAddWish = (wishlistId: string) => {
  const { readCountsAgain, recount, wishes } = useWishChanges(wishlistId);
  const { mutateAsync } = useMutation(api.wishlists.addWish.mutationOptions());

  return async (payload: Payload) => {
    const now = DateTime.nowUnsafe();
    let savedId = "";

    const refusal = await settleOptimistically({
      change: () => {
        wishes.insert(
          keptLive({
            ...payload,
            contentUpdatedAt: now,
            createdAt: now,
            id: crypto.randomUUID(),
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

        await wishes.utils.writeUpsert(keptLive(saved));
        await readCountsAgain();
      },
    });

    return Option.isNone(refusal) ? Option.some(savedId) : Option.none();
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

export const useDeleteWish = (wishlistId: string) => {
  const { readCountsAgain, recount, wishes } = useWishChanges(wishlistId);

  const { mutateAsync } = useMutation(
    api.wishlists.deleteWish.mutationOptions()
  );

  return async (id: string) =>
    await optimistically({
      change: () => {
        wishes.delete(id);
        recount(-1);
      },
      failed: () => m.wishes_delete_failed(),
      save: async () => {
        await mutateAsync({ params: { id } });
        await unlessGone(wishes.utils.writeDelete(id));
        await readCountsAgain();
      },
    });
};

/** Moves the Wish to History at once, with its reason, and archives it. */
export const useArchiveWish = (wishlistId: string) => {
  const { readCountsAgain, recount, wishes } = useWishChanges(wishlistId);

  const { mutateAsync } = useMutation(
    api.wishlists.archiveWish.mutationOptions()
  );

  return async (id: string, reason: typeof ArchiveReason.Type) =>
    await optimistically({
      change: () => {
        wishes.update(id, (draft) => {
          draft.archiveReason = reason;
          draft.archivedAt = DateTime.nowUnsafe();
        });
        recount(-1);
      },
      failed: () => m.wishes_archive_failed(),
      save: async () => {
        const saved = await mutateAsync({
          params: { id },
          payload: { reason },
        });

        await unlessGone(wishes.utils.writeUpdate(keptArchived(saved)));
        await readCountsAgain();
      },
    });
};

/** Brings the Wish back from History at once, and restores it. */
export const useRestoreWish = (wishlistId: string) => {
  const { readCountsAgain, recount, wishes } = useWishChanges(wishlistId);

  const { mutateAsync } = useMutation(
    api.wishlists.restoreWish.mutationOptions()
  );

  return async (id: string) =>
    await optimistically({
      change: () => {
        wishes.update(id, (draft) => {
          draft.archiveReason = null;
          draft.archivedAt = null;
        });
        recount(1);
      },
      failed: () => m.wishes_restore_failed(),
      save: async () => {
        const saved = await mutateAsync({ params: { id } });
        await unlessGone(wishes.utils.writeUpdate(keptLive(saved)));
        await readCountsAgain();
      },
    });
};
