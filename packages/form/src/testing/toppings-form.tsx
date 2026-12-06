import { Schema } from "effect";
import type { ReactElement } from "react";

import { schemaFormOptions } from "#/schema-form-options.ts";
import { useAppForm } from "#/use-app-form.ts";
import type { FieldComponents } from "#/use-app-form.ts";

const Toppings = Schema.Struct({ toppings: Schema.Array(Schema.String) });

const toppings = [
  { label: "Cheese", value: "cheese" },
  { description: "Black, pitted.", label: "Olives", value: "olives" },
  {
    label: "Peppers",
    media: <span aria-hidden data-testid="peppers-media" />,
    value: "peppers",
  },
];

function renderToppings(field: FieldComponents): ReactElement {
  return (
    <field.Root>
      <field.Label>Toppings</field.Label>
      <field.Checkboxes options={toppings} />
    </field.Root>
  );
}

export function ToppingsForm({
  initial,
  onSubmit,
}: Readonly<{
  initial: readonly string[];
  onSubmit: (toppings: readonly string[]) => void;
}>): ReactElement {
  const form = useAppForm({
    ...schemaFormOptions(Toppings, { toppings: initial }),
    onSubmit: ({ value }) => {
      onSubmit(value.toppings);
    },
  });

  return (
    <form.AppForm>
      <form.Root className="flex w-80 flex-col gap-2 p-4">
        <form.AppField name="toppings">{renderToppings}</form.AppField>
        <form.SubmitButton>Save</form.SubmitButton>
      </form.Root>
    </form.AppForm>
  );
}
