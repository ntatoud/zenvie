import { useQueryClient } from "@tanstack/react-query";
import { Effect, Schema } from "effect";

import type { FriendWish } from "@zenvie/contracts/wishlists/friend-wishlist";
import { ReservationComment } from "@zenvie/contracts/wishlists/reservation";
import { useMutation } from "@zenvie/effect-query/use-mutation";
import {
  failSubmit,
  optionalText,
  schemaFormOptions,
  useAppForm,
} from "@zenvie/form";
import { m } from "@zenvie/i18n/messages";
import {
  ResponsiveDialog,
  ResponsiveDialogContent,
  ResponsiveDialogDescription,
  ResponsiveDialogHeader,
  ResponsiveDialogTitle,
} from "@zenvie/ui/responsive-dialog";
import type { ResponsiveDialogController } from "@zenvie/ui/responsive-dialog";
import { toast } from "@zenvie/ui/toast";

import { api } from "#/lib/api.ts";
import { invalidate, invalidateOnSuccess } from "#/lib/invalidate.ts";
import {
  RESERVATION_KEYS,
  settleStaleRefusal,
} from "#/modules/friends/friend-wishes.ts";
import type { StaleRefusal } from "#/modules/friends/friend-wishes.ts";

const ReservationForm = Schema.Struct({
  comment: optionalText(ReservationComment),
});

const decode = Schema.decodeSync(ReservationForm);

type ReservableWish = Pick<FriendWish, "id" | "title"> & {
  readonly reservation: { readonly comment: string | null } | null;
};

const valuesOf = (wish: ReservableWish) => ({
  comment: wish.reservation?.comment ?? "",
});

const useReservationMutations = (controller: ResponsiveDialogController) => {
  const client = useQueryClient();

  const reserve = useMutation(
    api.wishlists.reserveWish.mutationOptions({
      onSuccess: async (_data, _variables, _onMutateResult, context) => {
        toast.success(m.friends_wish_reserved_toast());
        await invalidate(context, ...RESERVATION_KEYS);
      },
    })
  );

  const edit = useMutation(
    api.wishlists.editReservation.mutationOptions(
      invalidateOnSuccess(...RESERVATION_KEYS)
    )
  );

  const settleStale = (refusal: StaleRefusal) =>
    Effect.promise(async () => {
      controller.close();
      await settleStaleRefusal(refusal, { client });
    });

  return { edit, reserve, settleStale };
};

const useReservationForm = (
  wish: ReservableWish,
  controller: ResponsiveDialogController
) => {
  const { edit, reserve, settleStale } = useReservationMutations(controller);

  return useAppForm({
    ...schemaFormOptions(ReservationForm, valuesOf(wish)),
    onSubmit: async ({ value }) => {
      const request = { params: { id: wish.id }, payload: decode(value) };

      await (wish.reservation === null
        ? Effect.runPromise(
            reserve
              .mutate(request)
              .pipe(
                Effect.tapErrorTag(
                  ["WishAlreadyReserved", "WishArchived", "WishNotFound"],
                  settleStale
                ),
                Effect.catch(failSubmit(m.friends_wish_reserve_failed()))
              )
          )
        : Effect.runPromise(
            edit
              .mutate(request)
              .pipe(
                Effect.tapErrorTag(
                  ["ReservationNotFound", "WishNotFound"],
                  settleStale
                ),
                Effect.catch(failSubmit(m.friends_wish_edit_comment_failed()))
              )
          ));
      controller.close();
    },
  });
};

const ReservationDialogBody = ({
  controller,
  ownerName,
  wish,
}: {
  readonly controller: ResponsiveDialogController;
  readonly ownerName: string;
  readonly wish: ReservableWish;
}) => {
  const form = useReservationForm(wish, controller);

  const words =
    wish.reservation === null
      ? {
          submit: m.friends_wish_reserve(),
          title: m.friends_wish_reserve_title({ title: wish.title }),
        }
      : {
          submit: m.friends_wish_edit_comment_submit(),
          title: m.friends_wish_edit_comment_title({ title: wish.title }),
        };

  return (
    <>
      <ResponsiveDialogHeader>
        <ResponsiveDialogTitle>{words.title}</ResponsiveDialogTitle>
        <ResponsiveDialogDescription>
          {m.friends_wish_reserve_description({ name: ownerName })}
        </ResponsiveDialogDescription>
      </ResponsiveDialogHeader>
      <form.AppForm>
        <form.Root className="flex flex-col gap-6">
          <form.AppField name="comment">
            {(field) => (
              <field.Root>
                <field.Label>{m.friends_wish_comment_label()}</field.Label>
                <field.Textarea
                  placeholder={m.friends_wish_comment_placeholder()}
                />
              </field.Root>
            )}
          </form.AppField>
          <form.DialogFooter>
            <form.SubmitButton>{words.submit}</form.SubmitButton>
          </form.DialogFooter>
        </form.Root>
      </form.AppForm>
    </>
  );
};

/**
 * The comment of a Reservation, in a dialog, or a sheet on a phone: it
 * reserves `wish` while nobody has, and edits the caller's comment otherwise.
 * Refused because the page is out of date, it closes, and the Wishlist is
 * read again. The form starts over at each opening: the content unmounts.
 */
export const ReservationDialog = ({
  controller,
  ownerName,
  wish,
}: {
  readonly controller: ResponsiveDialogController;
  readonly ownerName: string;
  readonly wish: ReservableWish | undefined;
}) => (
  <ResponsiveDialog controller={controller}>
    <ResponsiveDialogContent>
      {wish !== undefined && (
        <ReservationDialogBody
          controller={controller}
          ownerName={ownerName}
          wish={wish}
        />
      )}
    </ResponsiveDialogContent>
  </ResponsiveDialog>
);
