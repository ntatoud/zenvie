import { Effect } from "effect";

import type { OwnedWish } from "@zenvie/contracts/wishlists/wish";
import type { Wishlist } from "@zenvie/contracts/wishlists/wishlist";
import { useMutation } from "@zenvie/effect-query/use-mutation";
import { failSubmit } from "@zenvie/form";
import { m } from "@zenvie/i18n/messages";
import type { ResponsiveDialogController } from "@zenvie/ui/responsive-dialog";

import { api } from "#/lib/api.ts";
import { invalidateOnSuccess } from "#/lib/invalidate.ts";
import { WishFormDialog } from "#/modules/wishlists/wish-form-dialog.tsx";
import type {
  WishFormSetup,
  WishSubmission,
} from "#/modules/wishlists/wish-form-dialog.tsx";
import { WISH_KEYS } from "#/modules/wishlists/wishlist-mutations.ts";

const useWishMutation = (wishlist: Wishlist) => {
  const add = useMutation(
    api.wishlists.addWish.mutationOptions(invalidateOnSuccess(...WISH_KEYS))
  );

  const edit = useMutation(
    api.wishlists.editWish.mutationOptions(invalidateOnSuccess(...WISH_KEYS))
  );

  return (wish: OwnedWish | null): WishFormSetup => {
    if (wish === null) {
      return {
        offerGiving: false,
        onSubmit: ({ payload }: WishSubmission) =>
          add
            .mutate({ params: { id: wishlist.id }, payload })
            .pipe(Effect.catch(failSubmit(m.wishes_add_failed()))),
        words: { submit: m.wishes_add_submit(), title: m.wishes_add_title() },
      };
    }

    return {
      offerGiving: false,
      onSubmit: ({ payload }: WishSubmission) =>
        edit
          .mutate({ params: { id: wish.id }, payload })
          .pipe(Effect.catch(failSubmit(m.wishes_edit_failed()))),
      words: { submit: m.wishes_edit_submit(), title: m.wishes_edit_title() },
    };
  };
};

/**
 * The form of a Wish, in a dialog, or a sheet on a phone: opened with `null`,
 * it adds a Wish to `wishlist`; opened with a Wish, it edits that Wish.
 */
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
