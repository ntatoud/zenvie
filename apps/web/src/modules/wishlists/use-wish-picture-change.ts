import type { QueryKey } from "@tanstack/react-query";
import { Effect } from "effect";

import { useMutation } from "@zenvie/effect-query/use-mutation";
import { failSubmit } from "@zenvie/form";
import { m } from "@zenvie/i18n/messages";

import { api } from "#/lib/api.ts";
import { invalidateOnSettled, toastingFailure } from "#/lib/invalidate.ts";
import type { WishPictureChange } from "#/modules/wishlists/wish-picture-draft.ts";

const quietly = <A, E>(sent: Effect.Effect<A, E>) =>
  sent.pipe(Effect.asVoid, Effect.ignore);

/**
 * Saves a Wish, `failure` the form's message when that fails, then sends the
 * form's picture change to the Owner's Wish or, with `secret`, to a Secret
 * Wish, or the address the server copies it from. A failed picture leaves
 * the Wish saved and says so in a toast: the form closes on it.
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

  const copyOptions = {
    ...invalidateOnSettled(...keys),
    ...toastingFailure(() => m.wishes_picture_not_copied()),
  };

  const copyOwn = useMutation(
    api.wishlists.copyWishPicture.mutationOptions(copyOptions)
  );

  const copySecret = useMutation(
    api.wishlists.copySecretWishPicture.mutationOptions(copyOptions)
  );

  const sentOf = (
    params: { readonly id: string },
    change: Exclude<WishPictureChange, { readonly kind: "keep" }>
  ) => {
    if (change.kind === "copy") {
      return quietly(
        (secret ? copySecret : copyOwn).mutate({
          params,
          payload: { address: change.address },
        })
      );
    }

    if (change.kind === "remove") {
      return quietly((secret ? removeSecret : removeOwn).mutate({ params }));
    }

    return quietly(
      (secret ? setSecret : setOwn).mutate({ params, payload: change.bytes })
    );
  };

  const send = (wishId: string, change: WishPictureChange) => {
    const params = { id: wishId };

    if (change.kind === "keep") {
      return Effect.void;
    }

    return sentOf(params, change);
  };

  return <E>(
    saved: Effect.Effect<{ readonly id: string }, E>,
    failure: string,
    change: WishPictureChange
  ) =>
    saved.pipe(
      Effect.catch(failSubmit(failure)),
      Effect.flatMap(({ id }) => send(id, change))
    );
};
