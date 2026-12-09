import type { OwnedWish } from "@zenvie/contracts/wishlists/wish";
import type { Wishlist } from "@zenvie/contracts/wishlists/wishlist";
import { m } from "@zenvie/i18n/messages";
import type { ResponsiveDialogController } from "@zenvie/ui/responsive-dialog";

import { useOptimisticWishSubmit } from "#/modules/wishlists/use-wish-picture-change.ts";
import { useAddWish, useEditWish } from "#/modules/wishlists/wish-changes.ts";
import { WishFormDialog } from "#/modules/wishlists/wish-form-dialog.tsx";
import { WISH_KEYS } from "#/modules/wishlists/wishlist-mutations.ts";

const useWishSetup = (wishlist: Wishlist) => {
  const add = useAddWish(wishlist.id);
  const edit = useEditWish(wishlist.id);
  const submit = useOptimisticWishSubmit(false, WISH_KEYS);

  return (wish: OwnedWish | null) => {
    if (wish === null) {
      return {
        offerGiving: false,
        onSubmit: submit(add, () => m.wishes_add_failed()),
        words: { submit: m.wishes_add_submit(), title: m.wishes_add_title() },
      };
    }

    return {
      offerGiving: false,
      onSubmit: submit(
        async (payload) => await edit(wish.id, payload),
        () => m.wishes_edit_failed()
      ),
      words: { submit: m.wishes_edit_submit(), title: m.wishes_edit_title() },
    };
  };
};

/**
 * Adds or edits a Wish: the change shows at once and the form closes on
 * submit, unless the form changes the Wish picture, which waits for the
 * saved Wish.
 */
export const WishDialog = ({
  wishlist,
  controller,
}: {
  readonly wishlist: Wishlist;
  readonly controller: ResponsiveDialogController<OwnedWish | null>;
}) => {
  const setup = useWishSetup(wishlist);

  return (
    <WishFormDialog
      controller={controller}
      currency={wishlist.currency}
      setup={setup}
    />
  );
};
