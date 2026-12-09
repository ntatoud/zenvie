import type { FriendSecretWish } from "@zenvie/contracts/wishlists/friend-wishlist";
import { m } from "@zenvie/i18n/messages";
import type { ResponsiveDialogController } from "@zenvie/ui/responsive-dialog";

import { useSecretWishChanges } from "#/modules/friends/friend-wish-changes.ts";
import type { FriendWishlistTarget } from "#/modules/friends/friend-wish-changes.ts";
import {
  RESERVATION_KEYS,
  refusalMessage,
} from "#/modules/friends/friend-wishes.ts";
import { useOptimisticWishSubmit } from "#/modules/wishlists/use-wish-picture-change.ts";
import { WishFormDialog } from "#/modules/wishlists/wish-form-dialog.tsx";

type SecretWish = typeof FriendSecretWish.Type;

const useSecretWishSetup = (target: FriendWishlistTarget) => {
  const changes = useSecretWishChanges(target);
  const submit = useOptimisticWishSubmit(true, RESERVATION_KEYS);

  const description = m.friends_secret_wish_add_description({
    name: target.ownerName,
  });

  return (wish: SecretWish | null) => {
    if (wish === null) {
      return {
        offerGiving: true,
        onSubmit: submit(changes.add, () => m.friends_secret_wish_add_failed()),
        words: {
          description,
          submit: m.wishes_add_submit(),
          title: m.friends_secret_wish_add(),
        },
      };
    }

    return {
      offerGiving: false,
      onSubmit: submit(
        async (payload) => await changes.edit(wish.id, payload),
        refusalMessage(m.friends_secret_wish_edit_failed)
      ),
      words: {
        description,
        submit: m.wishes_edit_submit(),
        title: m.friends_secret_wish_edit_title(),
      },
    };
  };
};

/**
 * Opened with `null`, adds a Secret Wish to `target`'s Wishlist; with a Secret
 * Wish, edits it. The change shows at once and the form closes on submit,
 * unless the form changes the picture, which waits for the saved Secret Wish.
 */
export const SecretWishDialog = ({
  controller,
  target,
}: {
  readonly controller: ResponsiveDialogController<SecretWish | null>;
  readonly target: FriendWishlistTarget;
}) => {
  const setup = useSecretWishSetup(target);

  return (
    <WishFormDialog
      controller={controller}
      currency={target.currency}
      setup={setup}
    />
  );
};
