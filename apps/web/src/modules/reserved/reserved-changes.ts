import { useMutation } from "@tanstack/react-query";

import type { ContributionInput } from "@zenvie/contracts/wishlists/contribution";
import type { ReservedWish } from "@zenvie/contracts/wishlists/reserved";
import { m } from "@zenvie/i18n/messages";
import { toast } from "@zenvie/ui/toast";

import { api } from "#/lib/api.ts";
import { invalidateOnSettled } from "#/lib/invalidate.ts";
import { optimistically, unlessGone } from "#/lib/optimistic-change.ts";
import {
  RESERVATION_KEYS,
  refusalMessage,
} from "#/modules/friends/friend-wishes.ts";
import { useReservedCollection } from "#/modules/reserved/reserved-collection.ts";

const READ_AGAIN = invalidateOnSettled(...RESERVATION_KEYS);

type Reservation = typeof ReservedWish.Type;

type ContributionValues = typeof ContributionInput.Type;

const withValues = (
  reservation: Reservation,
  { amount, comment }: ContributionValues
) => ({
  ...reservation,
  comment,
  contribution:
    reservation.contribution === null
      ? null
      : { ...reservation.contribution, amount },
});

/**
 * Edits the comment of one of my Reservations, cancels it, or dismisses one
 * left on a deleted Wish; edits or withdraws one of my Contributions: each shows at once in Reserved, and a refusal puts
 * it back with a toast that says why. Every Friend's Wishlist and Reserved
 * are read again once the server answered.
 */
export const useReservedChanges = () => {
  const reserved = useReservedCollection();

  const editReservation = useMutation(
    api.wishlists.editReservation.mutationOptions(READ_AGAIN)
  );

  const cancelReservation = useMutation(
    api.wishlists.cancelReservation.mutationOptions(READ_AGAIN)
  );

  const dismissReservation = useMutation(
    api.wishlists.dismissReservation.mutationOptions(READ_AGAIN)
  );

  const editContribution = useMutation(
    api.wishlists.editContribution.mutationOptions(READ_AGAIN)
  );

  const withdrawContribution = useMutation(
    api.wishlists.withdrawContribution.mutationOptions(READ_AGAIN)
  );

  const editComment = async (wishId: string, comment: string | null) => {
    await optimistically({
      change: () => {
        reserved.update(wishId, (draft) => {
          draft.reservation.comment = comment;
        });
      },
      failed: refusalMessage(m.friends_wish_edit_comment_failed),
      save: async () => {
        const saved = await editReservation.mutateAsync({
          params: { id: wishId },
          payload: { comment },
        });

        const row = reserved.get(wishId);

        if (row !== undefined) {
          await unlessGone(
            reserved.utils.writeUpdate({
              id: wishId,
              reservation: { ...row.reservation, comment: saved.comment },
            })
          );
        }
      },
    });
  };

  const removing =
    (
      remove: (wishId: string) => Promise<void>,
      done: () => string,
      failed: () => string
    ) =>
    async (wishId: string) => {
      await optimistically({
        change: () => {
          reserved.delete(wishId);
        },
        failed: refusalMessage(failed),
        save: async () => {
          await remove(wishId);
          toast.success(done());
          await unlessGone(reserved.utils.writeDelete(wishId));
        },
      });
    };

  const cancel = removing(
    async (id) => {
      await cancelReservation.mutateAsync({ params: { id } });
    },
    m.friends_wish_cancelled_toast,
    m.friends_wish_cancel_failed
  );

  const dismiss = removing(
    async (id) => {
      await dismissReservation.mutateAsync({ params: { id } });
    },
    m.reserved_dismissed_toast,
    m.reserved_dismiss_failed
  );

  const withdraw = removing(
    async (id) => {
      await withdrawContribution.mutateAsync({ params: { id } });
    },
    m.friends_contribution_withdrawn_toast,
    m.friends_contribution_withdraw_failed
  );

  const editMine = async (wishId: string, values: ContributionValues) => {
    await optimistically({
      change: () => {
        reserved.update(wishId, (draft) => {
          draft.reservation = withValues(draft.reservation, values);
        });
      },
      failed: refusalMessage(m.friends_contribution_edit_failed),
      save: async () => {
        const saved = await editContribution.mutateAsync({
          params: { id: wishId },
          payload: values,
        });

        const row = reserved.get(wishId);

        if (row !== undefined) {
          await unlessGone(
            reserved.utils.writeUpdate({
              id: wishId,
              reservation: withValues(row.reservation, saved),
            })
          );
        }
      },
    });
  };

  return { cancel, dismiss, editComment, editMine, withdraw };
};
