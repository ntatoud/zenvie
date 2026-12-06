import { Effect, Schema } from "effect";

import { EventDate } from "@zenvie/contracts/wishlists/wishlist";
import type { Wishlist } from "@zenvie/contracts/wishlists/wishlist";
import { useMutation } from "@zenvie/effect-query/use-mutation";
import {
  failSubmit,
  optionalText,
  schemaFormOptions,
  useAppForm,
} from "@zenvie/form";
import { m } from "@zenvie/i18n/messages";
import { Button } from "@zenvie/ui/button";
import {
  ResponsiveDialog,
  ResponsiveDialogContent,
  ResponsiveDialogHeader,
  ResponsiveDialogTitle,
} from "@zenvie/ui/responsive-dialog";
import type { ResponsiveDialogController } from "@zenvie/ui/responsive-dialog";

import { api } from "#/lib/api.ts";
import { invalidateOnSuccess } from "#/lib/invalidate.ts";

// A blank field clears the date, as the Remove button does.
const EventDateForm = Schema.Struct({ eventDate: optionalText(EventDate) });

const decode = Schema.decodeSync(EventDateForm);

const valuesOf = (wishlist: Wishlist) => ({
  eventDate: wishlist.eventDate ?? "",
});

const useEventDateForm = (
  wishlist: Wishlist,
  controller: ResponsiveDialogController
) => {
  const setEventDate = useMutation(
    api.wishlists.setEventDate.mutationOptions(
      invalidateOnSuccess(api.wishlists.list.key())
    )
  );

  return useAppForm({
    ...schemaFormOptions(EventDateForm, valuesOf(wishlist)),
    onSubmit: async ({ value }) => {
      await Effect.runPromise(
        setEventDate
          .mutate({
            params: { id: wishlist.id },
            payload: decode(value),
          })
          .pipe(Effect.catch(failSubmit(m.wishlists_event_date_failed())))
      );
      controller.close();
    },
  });
};

/**
 * A form to set, change or clear the event date of the Wishlist, with the
 * themed date picker, in a dialog, or a sheet on a phone.
 */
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
    // The refusal of text that is not a date (`field.Date`) holds until an edit, which this is.
    form.setFieldMeta("eventDate", (meta) => ({
      ...meta,
      errorMap: { ...meta.errorMap, onServer: undefined },
    }));
    await form.handleSubmit();
  };

  return (
    <ResponsiveDialog
      controller={controller}
      // Mounted while closed: each open starts from the Wishlist as it is now.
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
                    <Button
                      disabled={isSubmitting}
                      onClick={clear}
                      type="button"
                      variant="outline"
                    >
                      {m.wishlists_event_date_clear()}
                    </Button>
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
