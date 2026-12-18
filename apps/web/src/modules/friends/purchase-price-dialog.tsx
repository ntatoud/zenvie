import { Schema } from "effect";

import { schemaFormOptions, useAppForm, withFieldGroup } from "@zenvie/form";
import { m } from "@zenvie/i18n/messages";
import {
  ResponsiveDialog,
  ResponsiveDialogContent,
  ResponsiveDialogDescription,
  ResponsiveDialogHeader,
  ResponsiveDialogTitle,
} from "@zenvie/ui/responsive-dialog";
import type { ResponsiveDialogController } from "@zenvie/ui/responsive-dialog";

import { PriceText } from "#/modules/wishlists/wish-form.ts";

interface PricedWish {
  readonly id: string;
  readonly purchasePrice: number | null;
  readonly title: string;
}

type SavePurchasePrice = (
  wishId: string,
  purchasePrice: number | null
) => Promise<void>;

/** The Purchase price in `currency`, as text: blank means none. */
export const PurchasePriceField = withFieldGroup({
  defaultValues: { purchasePrice: "" },
  props: { currency: "" },
  render: function render({ currency, group }) {
    return (
      <group.AppField name="purchasePrice">
        {(field) => (
          <field.Root>
            <field.Label>
              {m.friends_purchase_price_field({ currency })}
            </field.Label>
            <field.Text inputMode="decimal" />
          </field.Root>
        )}
      </group.AppField>
    );
  },
});

const purchasePriceForm = (currency: string) =>
  Schema.Struct({ purchasePrice: PriceText(currency) });

const PurchasePriceDialogBody = ({
  controller,
  currency,
  save,
  wish,
}: {
  readonly controller: ResponsiveDialogController;
  readonly currency: string;
  readonly save: SavePurchasePrice;
  readonly wish: PricedWish;
}) => {
  const schema = purchasePriceForm(currency);

  const form = useAppForm({
    ...schemaFormOptions(
      schema,
      Schema.encodeSync(schema)({ purchasePrice: wish.purchasePrice })
    ),
    onSubmit: ({ value }) => {
      const { purchasePrice } = Schema.decodeSync(schema)(value);

      save(wish.id, purchasePrice).catch(reportError);
      controller.close();
    },
  });

  return (
    <>
      <ResponsiveDialogHeader>
        <ResponsiveDialogTitle>
          {m.friends_purchase_price_title({ title: wish.title })}
        </ResponsiveDialogTitle>
        <ResponsiveDialogDescription>
          {m.friends_purchase_price_description()}
        </ResponsiveDialogDescription>
      </ResponsiveDialogHeader>
      <form.AppForm>
        <form.Root className="flex flex-col gap-6">
          <PurchasePriceField
            currency={currency}
            fields={{ purchasePrice: "purchasePrice" }}
            form={form}
          />
          <form.DialogFooter>
            <form.SubmitButton>
              {m.friends_purchase_price_submit()}
            </form.SubmitButton>
          </form.DialogFooter>
        </form.Root>
      </form.AppForm>
    </>
  );
};

/**
 * The Purchase price of my Reservation, in a dialog, or a sheet on a phone:
 * blank clears it. It closes on submit; the change shows at once.
 */
export const PurchasePriceDialog = ({
  controller,
  currency,
  save,
  wish,
}: {
  readonly controller: ResponsiveDialogController;
  readonly currency: string;
  readonly save: SavePurchasePrice;
  readonly wish: PricedWish | null;
}) => (
  <ResponsiveDialog controller={controller}>
    <ResponsiveDialogContent>
      {wish !== null && (
        <PurchasePriceDialogBody
          controller={controller}
          currency={currency}
          save={save}
          wish={wish}
        />
      )}
    </ResponsiveDialogContent>
  </ResponsiveDialog>
);
