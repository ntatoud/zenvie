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
import { PurchasePriceField } from "#/modules/friends/purchase-price-dialog.tsx";
import { PriceText } from "#/modules/wishlists/wish-form.ts";

const reservationForm = (currency: string) =>
  Schema.Struct({
    comment: optionalText(ReservationComment),
    openToSharing: Schema.Boolean,
    purchasePrice: PriceText(currency),
  });

type ReservableWish = Pick<FriendWish, "id" | "title"> & {
  readonly reservation: { readonly comment: string | null } | null;
};

const valuesOf = (wish: ReservableWish) => ({
  comment: wish.reservation?.comment ?? "",
  openToSharing: false,
  purchasePrice: "",
});

/** What only a new Reservation takes, while the `contributions` Feature flag is on. */
export interface NewReservation {
  readonly openToSharing: boolean;
  readonly purchasePrice: number | null;
}

export type SaveReservation = (
  wish: ReservableWish,
  comment: string | null,
  reserving: NewReservation
) => Promise<void>;

interface DialogProps {
  readonly controller: ResponsiveDialogController;
  readonly currency: string;
  readonly ownerName: string;
  readonly save: SaveReservation;
}

const useReservationForm = (
  wish: ReservableWish,
  { controller, currency, save }: DialogProps
) => {
  const schema = reservationForm(currency);

  return useAppForm({
    ...schemaFormOptions(schema, valuesOf(wish)),
    onSubmit: ({ value }) => {
      const { comment, ...reserving } = Schema.decodeSync(schema)(value);

      save(wish, comment, reserving).catch(reportError);
      controller.close();
    },
  });
};

const ReservationDialogBody = ({
  wish,
  ...props
}: DialogProps & { readonly wish: ReservableWish }) => {
  const { currency, ownerName } = props;
  const form = useReservationForm(wish, props);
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
          {offerSharing && (
            <PurchasePriceField
              currency={currency}
              fields={{ purchasePrice: "purchasePrice" }}
              form={form}
            />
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
 * A Reservation's comment, in a dialog or a phone sheet: `save` reserves `wish`
 * while nobody has, with its sharing and Purchase price in `currency`, and
 * edits my comment otherwise. The form starts over at each opening.
 */
export const ReservationDialog = ({
  wish,
  ...props
}: DialogProps & { readonly wish: ReservableWish | undefined }) => (
  <ResponsiveDialog controller={props.controller}>
    <ResponsiveDialogContent>
      {wish !== undefined && <ReservationDialogBody wish={wish} {...props} />}
    </ResponsiveDialogContent>
  </ResponsiveDialog>
);
