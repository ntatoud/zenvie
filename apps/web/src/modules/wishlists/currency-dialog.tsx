import { Effect, Schema } from "effect";

import { ChangeCurrency } from "@zenvie/contracts/wishlists/wishlist";
import type { Wishlist } from "@zenvie/contracts/wishlists/wishlist";
import { useMutation } from "@zenvie/effect-query/use-mutation";
import { failSubmit, schemaFormOptions, useAppForm } from "@zenvie/form";
import { m } from "@zenvie/i18n/messages";
import {
  ResponsiveDialog,
  ResponsiveDialogContent,
  ResponsiveDialogDescription,
  ResponsiveDialogHeader,
  ResponsiveDialogTitle,
} from "@zenvie/ui/responsive-dialog";
import type { ResponsiveDialogController } from "@zenvie/ui/responsive-dialog";

import { api } from "#/lib/api.ts";
import { invalidateOnSuccess } from "#/lib/invalidate.ts";
import { renderCurrencyField } from "#/modules/wishlists/currency-field.tsx";

const decodeChangeCurrency = Schema.decodeSync(ChangeCurrency);

const useCurrencyForm = (
  wishlist: Wishlist,
  controller: ResponsiveDialogController
) => {
  const change = useMutation(
    api.wishlists.changeCurrency.mutationOptions(
      invalidateOnSuccess(api.wishlists.list.key())
    )
  );

  return useAppForm({
    ...schemaFormOptions(ChangeCurrency, { currency: wishlist.currency }),
    onSubmit: async ({ value }) => {
      await Effect.runPromise(
        change
          .mutate({
            params: { id: wishlist.id },
            payload: decodeChangeCurrency(value),
          })
          .pipe(Effect.catch(failSubmit(m.wishlists_currency_failed())))
      );
      controller.close();
    },
  });
};

/** A form to change the currency of the Wishlist, in a dialog, or a sheet on a phone. */
export const CurrencyDialog = ({
  wishlist,
  controller,
}: {
  readonly wishlist: Wishlist;
  readonly controller: ResponsiveDialogController;
}) => {
  const form = useCurrencyForm(wishlist, controller);

  return (
    <ResponsiveDialog
      controller={controller}
      // Mounted while closed: each open starts from the Wishlist as it is now.
      onOpenChange={(open) => {
        if (open) {
          form.reset({ currency: wishlist.currency });
        }
      }}
    >
      <ResponsiveDialogContent>
        <ResponsiveDialogHeader>
          <ResponsiveDialogTitle>
            {m.wishlists_currency_title()}
          </ResponsiveDialogTitle>
          <ResponsiveDialogDescription>
            {m.wishlists_currency_description()}
          </ResponsiveDialogDescription>
        </ResponsiveDialogHeader>
        <form.AppForm>
          <form.Root className="flex flex-col gap-6">
            <form.AppField name="currency">{renderCurrencyField}</form.AppField>
            <form.DialogFooter>
              <form.SubmitButton>
                {m.wishlists_currency_submit()}
              </form.SubmitButton>
            </form.DialogFooter>
          </form.Root>
        </form.AppForm>
      </ResponsiveDialogContent>
    </ResponsiveDialog>
  );
};
