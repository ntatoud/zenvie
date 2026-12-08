import type { OwnedWish } from "@zenvie/contracts/wishlists/wish";
import { m } from "@zenvie/i18n/messages";
import type { Confirm } from "@zenvie/ui/alert-dialog";

import { ConfirmDeleteDialog } from "#/modules/app/confirm-delete-dialog.tsx";
import { useDeleteWish } from "#/modules/wishlists/wish-changes.ts";

/** Asks `confirm` before deleting the Wish, which its Owner never sees again, and deletes it on yes. */
export const useConfirmedDeleteWish = (
  confirm: Confirm<OwnedWish>,
  wishlistId: string
) => {
  const remove = useDeleteWish(wishlistId);

  return async (wish: OwnedWish) => {
    if (await confirm(wish)) {
      await remove(wish.id);
    }
  };
};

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
