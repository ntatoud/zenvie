import { Schema } from "effect";

import type { FriendWish } from "@zenvie/contracts/wishlists/friend-wishlist";
import { ReservationComment } from "@zenvie/contracts/wishlists/reservation";
import { optionalText, schemaFormOptions, useAppForm } from "@zenvie/form";
import { m } from "@zenvie/i18n/messages";
import {
  ResponsiveDialog,
  ResponsiveDialogContent,
  ResponsiveDialogDescription,
  ResponsiveDialogHeader,
  ResponsiveDialogTitle,
} from "@zenvie/ui/responsive-dialog";
import type { ResponsiveDialogController } from "@zenvie/ui/responsive-dialog";

import { useContributionsOn } from "#/modules/friends/contributions-on.ts";

const ReservationForm = Schema.Struct({
  comment: optionalText(ReservationComment),
  openToSharing: Schema.Boolean,
});

const decode = Schema.decodeSync(ReservationForm);

type ReservableWish = Pick<FriendWish, "id" | "title"> & {
  readonly reservation: { readonly comment: string | null } | null;
};

const valuesOf = (wish: ReservableWish) => ({
  comment: wish.reservation?.comment ?? "",
  openToSharing: false,
});

/** `openToSharing` counts only for a new Reservation. */
export type SaveReservation = (
  wish: ReservableWish,
  comment: string | null,
  openToSharing: boolean
) => Promise<void>;

const useReservationForm = (
  wish: ReservableWish,
  controller: ResponsiveDialogController,
  save: SaveReservation
) =>
  useAppForm({
    ...schemaFormOptions(ReservationForm, valuesOf(wish)),
    onSubmit: ({ value }) => {
      const { comment, openToSharing } = decode(value);

      save(wish, comment, openToSharing).catch(reportError);
      controller.close();
    },
  });

const ReservationDialogBody = ({
  controller,
  ownerName,
  save,
  wish,
}: {
  readonly controller: ResponsiveDialogController;
  readonly ownerName: string;
  readonly save: SaveReservation;
  readonly wish: ReservableWish;
}) => {
  const form = useReservationForm(wish, controller, save);
  const offerSharing = useContributionsOn() && wish.reservation === null;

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
          {offerSharing && (
            <form.AppField name="openToSharing">
              {(field) => (
                <field.Root>
                  <div className="flex items-center justify-between gap-4">
                    <field.Label>{m.friends_wish_sharing_label()}</field.Label>
                    <field.Switch />
                  </div>
                  <field.Description>
                    {m.friends_wish_sharing_description()}
                  </field.Description>
                </field.Root>
              )}
            </form.AppField>
          )}
          <form.DialogFooter>
            <form.SubmitButton>{words.submit}</form.SubmitButton>
          </form.DialogFooter>
        </form.Root>
      </form.AppForm>
    </>
  );
};

/**
 * The comment of a Reservation, in a dialog, or a sheet on a phone: `save`
 * reserves `wish` while nobody has, and edits the caller's comment otherwise.
 * It closes on submit; the change shows at once. The form starts over at each
 * opening: the content unmounts.
 */
export const ReservationDialog = ({
  controller,
  ownerName,
  save,
  wish,
}: {
  readonly controller: ResponsiveDialogController;
  readonly ownerName: string;
  readonly save: SaveReservation;
  readonly wish: ReservableWish | undefined;
}) => (
  <ResponsiveDialog controller={controller}>
    <ResponsiveDialogContent>
      {wish !== undefined && (
        <ReservationDialogBody
          controller={controller}
          ownerName={ownerName}
          save={save}
          wish={wish}
        />
      )}
    </ResponsiveDialogContent>
  </ResponsiveDialog>
);
