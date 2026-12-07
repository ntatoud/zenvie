import { Effect } from "effect";

import type { FriendSecretWish } from "@zenvie/contracts/wishlists/friend-wishlist";
import { useMutation } from "@zenvie/effect-query/use-mutation";
import { failSubmit } from "@zenvie/form";
import { m } from "@zenvie/i18n/messages";
import type { ResponsiveDialogController } from "@zenvie/ui/responsive-dialog";

import { api } from "#/lib/api.ts";
import { invalidateOnSuccess } from "#/lib/invalidate.ts";
import {
  isStaleRefusal,
  RESERVATION_KEYS,
  settleStaleRefusal,
} from "#/modules/friends/friend-wishes.ts";
import { useWishPictureChange } from "#/modules/wishlists/use-wish-picture-change.ts";
import { WishFormDialog } from "#/modules/wishlists/wish-form-dialog.tsx";
import type { WishSubmission } from "#/modules/wishlists/wish-form-dialog.tsx";

export interface SecretWishTarget {
  readonly currency: string;
  readonly handle: string;
  readonly ownerName: string;
  readonly wishlistId: string;
}

type SecretWish = typeof FriendSecretWish.Type;

const useSecretWishMutation = (
  target: SecretWishTarget,
  controller: ResponsiveDialogController<SecretWish | null>
) => {
  const add = useMutation(
    api.wishlists.addSecretWish.mutationOptions(
      invalidateOnSuccess(...RESERVATION_KEYS)
    )
  );

  const edit = useMutation(
    api.wishlists.editSecretWish.mutationOptions({
      onError: async (error, _variables, _onMutateResult, context) => {
        if (isStaleRefusal(error)) {
          controller.close();
          await settleStaleRefusal(error, context);
        }
      },
      ...invalidateOnSuccess(...RESERVATION_KEYS),
    })
  );

  const sendPicture = useWishPictureChange(true, RESERVATION_KEYS);

  const description = m.friends_secret_wish_add_description({
    name: target.ownerName,
  });

  return (wish: SecretWish | null) => {
    if (wish === null) {
      return {
        offerGiving: true,
        onSubmit: ({ giving, payload, picture }: WishSubmission) =>
          add
            .mutate({
              params: { handle: target.handle, id: target.wishlistId },
              payload: { ...payload, reserve: giving },
            })
            .pipe(
              Effect.catch(failSubmit(m.friends_secret_wish_add_failed())),
              Effect.flatMap((added) => sendPicture(added.id, picture))
            ),
        words: {
          description,
          submit: m.wishes_add_submit(),
          title: m.friends_secret_wish_add(),
        },
      };
    }

    return {
      offerGiving: false,
      onSubmit: ({ payload, picture }: WishSubmission) =>
        edit.mutate({ params: { id: wish.id }, payload }).pipe(
          Effect.catch(failSubmit(m.friends_secret_wish_edit_failed())),
          Effect.flatMap(() => sendPicture(wish.id, picture))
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
 * Wish, edits it. An edit refused because the page is out of date closes the
 * dialog and reads the Wishlist again.
 */
export const SecretWishDialog = ({
  controller,
  target,
}: {
  readonly controller: ResponsiveDialogController<SecretWish | null>;
  readonly target: SecretWishTarget;
}) => {
  const setup = useSecretWishMutation(target, controller);

  return (
    <WishFormDialog
      controller={controller}
      currency={target.currency}
      setup={setup}
    />
  );
};
