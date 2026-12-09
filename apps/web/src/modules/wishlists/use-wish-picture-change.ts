import type { QueryKey } from "@tanstack/react-query";
import { Effect, Result } from "effect";

import type { WishInput } from "@zenvie/contracts/wishlists/wish";
import { useMutation } from "@zenvie/effect-query/use-mutation";
import { failSubmit } from "@zenvie/form";
import { m } from "@zenvie/i18n/messages";
import { toast } from "@zenvie/ui/toast";

import { api } from "#/lib/api.ts";
import { invalidateOnSettled, toastingFailure } from "#/lib/invalidate.ts";
import type { WishSubmission } from "#/modules/wishlists/wish-form-dialog.tsx";
import type { WishPictureChange } from "#/modules/wishlists/wish-picture-draft.ts";

const quietly = <A, E>(sent: Effect.Effect<A, E>) =>
  sent.pipe(Effect.asVoid, Effect.ignore);

const useWishPictureChange = (secret: boolean, keys: readonly QueryKey[]) => {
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
    change: WishPictureChange
  ) => saved.pipe(Effect.flatMap(({ id }) => send(id, change)));
};

type Saved = Result.Result<string, string | undefined>;

type Save = (payload: typeof WishInput.Type, giving: boolean) => Promise<Saved>;

type Failed = (refusalTag: string | undefined) => string;

const toastIfRefused = async (saving: Promise<Saved>, failed: Failed) => {
  const saved = await saving;

  if (Result.isFailure(saved)) {
    toast.error(failed(saved.failure));
  }
};

/**
 * A Wish form's submit for `save`, which shows at once and resolves with the
 * saved id or the refusal's `_tag`: the form closes, and `failed` of the tag
 * shows in a toast. A picture change waits, and shows it in the form.
 */
export const useOptimisticWishSubmit = (
  secret: boolean,
  keys: readonly QueryKey[]
) => {
  const saveWithPicture = useWishPictureChange(secret, keys);

  return (save: Save, failed: Failed) =>
    ({ giving, payload, picture }: WishSubmission) => {
      const saving = save(payload, giving);

      if (picture.kind === "keep") {
        toastIfRefused(saving, failed).catch(reportError);

        return Effect.void;
      }

      const saved = Effect.promise(async () => await saving).pipe(
        Effect.flatMap(
          Result.match({
            onFailure: (refusalTag) =>
              failSubmit(failed(refusalTag))(refusalTag),
            onSuccess: (id) => Effect.succeed({ id }),
          })
        )
      );

      return saveWithPicture(saved, picture);
    };
};
