import { useMutation } from "@tanstack/react-query";
import { Schema } from "effect";

import type { FriendSecretWish } from "@zenvie/contracts/wishlists/friend-wishlist";
import { SecretWishReserved } from "@zenvie/contracts/wishlists/secret-wish";
import { m } from "@zenvie/i18n/messages";
import type { Confirm } from "@zenvie/ui/alert-dialog";
import { toast } from "@zenvie/ui/toast";

import { api } from "#/lib/api.ts";
import { invalidate, invalidateOnSuccess } from "#/lib/invalidate.ts";
import { ConfirmDeleteDialog } from "#/modules/app/confirm-delete-dialog.tsx";
import {
  isStaleRefusal,
  RESERVATION_KEYS,
  settleStaleRefusal,
} from "#/modules/friends/friend-wishes.ts";

type SecretWish = typeof FriendSecretWish.Type;

const isSecretWishReserved = Schema.is(SecretWishReserved);

/**
 * Asks `confirm` before deleting a Secret Wish I added, and deletes it on
 * yes. Refused while another Friend holds its Reservation, or because the
 * page is out of date, a toast says why, and the Wishlist is read again.
 */
export const useDeleteSecretWish = (confirm: Confirm<SecretWish>) => {
  const remove = useMutation(
    api.wishlists.deleteSecretWish.mutationOptions({
      onError: async (error, _variables, _onMutateResult, context) => {
        if (isSecretWishReserved(error)) {
          toast.error(m.friends_secret_wish_reserved_by_other());
          await invalidate(context, ...RESERVATION_KEYS);
        } else if (isStaleRefusal(error)) {
          await settleStaleRefusal(error, context);
        } else {
          toast.error(m.friends_secret_wish_delete_failed());
        }
      },
      ...invalidateOnSuccess(...RESERVATION_KEYS),
    })
  );

  return async (wish: SecretWish) => {
    if (await confirm(wish)) {
      remove.mutate({ params: { id: wish.id } });
    }
  };
};

/** The question `useDeleteSecretWish` asks, of a Secret Wish on the Wishlist of `ownerName`. */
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
