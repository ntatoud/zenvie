import type { QueryKey } from "@tanstack/react-query";
import { Effect } from "effect";

import { useMutation } from "@zenvie/effect-query/use-mutation";
import { m } from "@zenvie/i18n/messages";

import { api } from "#/lib/api.ts";
import { invalidateOnSettled, toastingFailure } from "#/lib/invalidate.ts";
import type { WishPictureChange } from "#/modules/wishlists/wish-picture-draft.ts";

/**
 * Sends a Wish form's picture change once the Wish is saved, to the Owner's
 * Wish or, with `secret`, to a Secret Wish. A failure leaves the Wish saved
 * and says so in a toast: the form already closed on it.
 */
export const useWishPictureChange = (
  secret: boolean,
  keys: readonly QueryKey[]
) => {
  const options = {
    ...invalidateOnSettled(...keys),
    ...toastingFailure(() => m.wishes_picture_failed()),
  };

  const setOwn = useMutation(
    api.wishlists.setWishPicture.mutationOptions(options)
  );

  const removeOwn = useMutation(
    api.wishlists.removeWishPicture.mutationOptions(options)
  );

  const setSecret = useMutation(
    api.wishlists.setSecretWishPicture.mutationOptions(options)
  );

  const removeSecret = useMutation(
    api.wishlists.removeSecretWishPicture.mutationOptions(options)
  );

  return (wishId: string, change: WishPictureChange) => {
    const params = { id: wishId };

    if (change.kind === "keep") {
      return Effect.void;
    }

    const sent =
      change.kind === "remove"
        ? (secret ? removeSecret : removeOwn).mutate({ params })
        : (secret ? setSecret : setOwn).mutate({
            params,
            payload: change.bytes,
          });

    return sent.pipe(Effect.asVoid, Effect.ignore);
  };
};
