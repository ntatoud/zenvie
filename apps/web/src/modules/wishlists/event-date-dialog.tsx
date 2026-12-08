import { Schema } from "effect";

import { EventDate } from "@zenvie/contracts/wishlists/wishlist";
import type { Wishlist } from "@zenvie/contracts/wishlists/wishlist";
import { optionalText, schemaFormOptions, useAppForm } from "@zenvie/form";
import { m } from "@zenvie/i18n/messages";
import {
  ResponsiveDialog,
  ResponsiveDialogContent,
  ResponsiveDialogHeader,
  ResponsiveDialogTitle,
} from "@zenvie/ui/responsive-dialog";
import type { ResponsiveDialogController } from "@zenvie/ui/responsive-dialog";

import { WriteButton } from "#/modules/offline/write-button.tsx";
import { useSetEventDate } from "#/modules/wishlists/wishlist-changes.ts";

const EventDateForm = Schema.Struct({ eventDate: optionalText(EventDate) });

const decode = Schema.decodeSync(EventDateForm);

const valuesOf = (wishlist: Wishlist) => ({
  eventDate: wishlist.eventDate ?? "",
});

const useEventDateForm = (
  wishlist: Wishlist,
  controller: ResponsiveDialogController
) => {
  const setEventDate = useSetEventDate();

  return useAppForm({
    ...schemaFormOptions(EventDateForm, valuesOf(wishlist)),
    onSubmit: async ({ value }) => {
      controller.close();
      await setEventDate(wishlist.id, decode(value));
    },
  });
};

export const EventDateDialog = ({
  wishlist,
  controller,
}: {
  readonly wishlist: Wishlist;
  readonly controller: ResponsiveDialogController;
}) => {
  const form = useEventDateForm(wishlist, controller);

  const clear = async () => {
    form.setFieldValue("eventDate", "");
    form.setFieldMeta("eventDate", (meta) => ({
      ...meta,
      errorMap: { ...meta.errorMap, onServer: undefined },
    }));
    await form.handleSubmit();
  };

  return (
    <ResponsiveDialog
      controller={controller}
      onOpenChange={(open) => {
        if (open) {
          form.reset(valuesOf(wishlist));
        }
      }}
    >
      <ResponsiveDialogContent>
        <ResponsiveDialogHeader>
          <ResponsiveDialogTitle>
            {m.wishlists_event_date_title()}
          </ResponsiveDialogTitle>
        </ResponsiveDialogHeader>
        <form.AppForm>
          <form.Root className="flex flex-col gap-6">
            <form.AppField name="eventDate">
              {(field) => (
                <field.Root>
                  <field.Label>{m.wishlists_event_date()}</field.Label>
                  <field.Date />
                </field.Root>
              )}
            </form.AppField>
            <form.DialogFooter>
              {wishlist.eventDate === null ? null : (
                <form.Subscribe selector={(state) => state.isSubmitting}>
                  {(isSubmitting) => (
                    <WriteButton
                      disabled={isSubmitting}
                      onClick={clear}
                      type="button"
                      variant="outline"
                    >
                      {m.wishlists_event_date_clear()}
                    </WriteButton>
                  )}
                </form.Subscribe>
              )}
              <form.SubmitButton>
                {m.wishlists_event_date_save()}
              </form.SubmitButton>
            </form.DialogFooter>
          </form.Root>
        </form.AppForm>
      </ResponsiveDialogContent>
    </ResponsiveDialog>
  );
};
