import type { FriendSecretWish } from "@zenvie/contracts/wishlists/friend-wishlist";
import { m } from "@zenvie/i18n/messages";
import type { Confirm } from "@zenvie/ui/alert-dialog";

import { ConfirmDeleteDialog } from "#/modules/app/confirm-delete-dialog.tsx";
import { useSecretWishChanges } from "#/modules/friends/friend-wish-changes.ts";
import type { FriendWishlistPlace } from "#/modules/friends/friend-wish-changes.ts";

type SecretWish = typeof FriendSecretWish.Type;

/**
 * Asks `confirm` before deleting a Secret Wish I added, and deletes it at
 * once on yes. Refused while another Friend holds its Reservation, or because
 * the page is out of date, it comes back with a toast that says why.
 */
export const useDeleteSecretWish = (
  confirm: Confirm<SecretWish>,
  place: FriendWishlistPlace
) => {
  const { remove } = useSecretWishChanges(place);

  return async (wish: SecretWish) => {
    if (await confirm(wish)) {
      await remove(wish.id);
    }
  };
};

export const DeleteSecretWishDialog = ({
  confirm,
  ownerName,
}: {
  readonly confirm: Confirm<SecretWish>;
  readonly ownerName: string;
}) => (
  <ConfirmDeleteDialog
    confirm={confirm}
    description={m.friends_secret_wish_delete_description({ name: ownerName })}
    title={(wish) => m.wishes_delete_title({ title: wish.title })}
  />
);
