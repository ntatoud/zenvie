import { Effect } from "effect";

import type { OwnedWish } from "@zenvie/contracts/wishlists/wish";
import type { Wishlist } from "@zenvie/contracts/wishlists/wishlist";
import { useMutation } from "@zenvie/effect-query/use-mutation";
import { failSubmit } from "@zenvie/form";
import { m } from "@zenvie/i18n/messages";
import type { ResponsiveDialogController } from "@zenvie/ui/responsive-dialog";

import { api } from "#/lib/api.ts";
import { invalidateOnSuccess } from "#/lib/invalidate.ts";
import { useWishPictureChange } from "#/modules/wishlists/use-wish-picture-change.ts";
import { WishFormDialog } from "#/modules/wishlists/wish-form-dialog.tsx";
import type { WishSubmission } from "#/modules/wishlists/wish-form-dialog.tsx";
import { WISH_KEYS } from "#/modules/wishlists/wishlist-mutations.ts";

const useWishMutation = (wishlist: Wishlist) => {
  const add = useMutation(
    api.wishlists.addWish.mutationOptions(invalidateOnSuccess(...WISH_KEYS))
  );

  const edit = useMutation(
    api.wishlists.editWish.mutationOptions(invalidateOnSuccess(...WISH_KEYS))
  );

  const sendPicture = useWishPictureChange(false, WISH_KEYS);

  return (wish: OwnedWish | null) => {
    if (wish === null) {
      return {
        offerGiving: false,
        onSubmit: ({ payload, picture }: WishSubmission) =>
          add.mutate({ params: { id: wishlist.id }, payload }).pipe(
            Effect.catch(failSubmit(m.wishes_add_failed())),
            Effect.flatMap((added) => sendPicture(added.id, picture))
          ),
        words: { submit: m.wishes_add_submit(), title: m.wishes_add_title() },
      };
    }

    return {
      offerGiving: false,
      onSubmit: ({ payload, picture }: WishSubmission) =>
        edit.mutate({ params: { id: wish.id }, payload }).pipe(
          Effect.catch(failSubmit(m.wishes_edit_failed())),
          Effect.flatMap(() => sendPicture(wish.id, picture))
        ),
      words: { submit: m.wishes_edit_submit(), title: m.wishes_edit_title() },
    };
  };
};

export const WishDialog = ({
  wishlist,
  controller,
}: {
  readonly wishlist: Wishlist;
  readonly controller: ResponsiveDialogController<OwnedWish | null>;
}) => {
  const setup = useWishMutation(wishlist);

  return (
    <WishFormDialog
      controller={controller}
      currency={wishlist.currency}
      setup={setup}
    />
  );
};
