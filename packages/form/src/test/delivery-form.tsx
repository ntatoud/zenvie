import { Schema } from "effect";

import { schemaFormOptions } from "#/schema-form-options.ts";
import { useAppForm } from "#/use-app-form.ts";
import type { FieldComponents } from "#/use-app-form.ts";

const Delivery = Schema.Struct({
  delivery: Schema.Literals(["pickup", "shipping"]),
});

const deliveries = [
  { label: "Pickup", value: "pickup" },
  { label: "Shipping", value: "shipping" },
];

function renderDelivery(field: FieldComponents) {
  return (
    <field.Root>
      <field.Label>Delivery</field.Label>
      <field.Segmented options={deliveries} />
    </field.Root>
  );
}

/** A form of one choice among a few, always made, `field.Segmented`. */
export function DeliveryForm({
  onSubmit,
}: Readonly<{
  onSubmit: (delivery: string) => void;
}>) {
  const form = useAppForm({
    ...schemaFormOptions(Delivery, { delivery: "pickup" }),
    onSubmit: ({ value }) => {
      onSubmit(value.delivery);
    },
  });

  return (
    <form.AppForm>
      <form.Root className="flex w-80 flex-col gap-2 p-4">
        <form.AppField name="delivery">{renderDelivery}</form.AppField>
        <form.SubmitButton>Save</form.SubmitButton>
      </form.Root>
    </form.AppForm>
  );
}
