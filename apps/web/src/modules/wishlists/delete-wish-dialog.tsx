import { useMutation } from "@tanstack/react-query";

import type { OwnedWish } from "@zenvie/contracts/wishlists/wish";
import { m } from "@zenvie/i18n/messages";
import type { Confirm } from "@zenvie/ui/alert-dialog";

import { api } from "#/lib/api.ts";
import { invalidateOnSuccess, toastingFailure } from "#/lib/invalidate.ts";
import { ConfirmDeleteDialog } from "#/modules/app/confirm-delete-dialog.tsx";
import { WISH_KEYS } from "#/modules/wishlists/wishlist-mutations.ts";

/** Asks `confirm` before deleting the Wish, which its Owner never sees again, and deletes it on yes. */
export const useDeleteWish = (confirm: Confirm<OwnedWish>) => {
  const remove = useMutation(
    api.wishlists.deleteWish.mutationOptions({
      ...toastingFailure(m.wishes_delete_failed),
      ...invalidateOnSuccess(...WISH_KEYS),
    })
  );

  return async (wish: OwnedWish) => {
    if (await confirm(wish)) {
      remove.mutate({ params: { id: wish.id } });
    }
  };
};

/** The question `useDeleteWish` asks. */
export const DeleteWishDialog = ({
  confirm,
}: {
  readonly confirm: Confirm<OwnedWish>;
}) => (
  <ConfirmDeleteDialog
    confirm={confirm}
    description={m.wishes_delete_description()}
    title={(wish) => m.wishes_delete_title({ title: wish.title })}
  />
);
