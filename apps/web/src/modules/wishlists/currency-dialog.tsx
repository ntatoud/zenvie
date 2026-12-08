import { Schema } from "effect";

import { ChangeCurrency } from "@zenvie/contracts/wishlists/wishlist";
import type { Wishlist } from "@zenvie/contracts/wishlists/wishlist";
import { schemaFormOptions, useAppForm } from "@zenvie/form";
import { m } from "@zenvie/i18n/messages";
import {
  ResponsiveDialog,
  ResponsiveDialogContent,
  ResponsiveDialogDescription,
  ResponsiveDialogHeader,
  ResponsiveDialogTitle,
} from "@zenvie/ui/responsive-dialog";
import type { ResponsiveDialogController } from "@zenvie/ui/responsive-dialog";

import { renderCurrencyField } from "#/modules/wishlists/currency-field.tsx";
import { useChangeCurrency } from "#/modules/wishlists/wishlist-changes.ts";

const decodeChangeCurrency = Schema.decodeSync(ChangeCurrency);

const useCurrencyForm = (
  wishlist: Wishlist,
  controller: ResponsiveDialogController
) => {
  const change = useChangeCurrency();

  return useAppForm({
    ...schemaFormOptions(ChangeCurrency, { currency: wishlist.currency }),
    onSubmit: async ({ value }) => {
      controller.close();
      await change(wishlist.id, decodeChangeCurrency(value));
    },
  });
};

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
