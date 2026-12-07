import { Schema } from "effect";

import { schemaFormOptions } from "#/schema-form-options.ts";
import { useAppForm } from "#/use-app-form.ts";
import type { FieldComponents } from "#/use-app-form.ts";

const Due = Schema.Struct({ due: Schema.String });

function renderDue(field: FieldComponents) {
  return (
    <field.Root>
      <field.Label>Due date</field.Label>
      <field.Date />
    </field.Root>
  );
}

/** A form of a date that may stay empty: it submits `YYYY-MM-DD`, or `""` for none. */
export function DateForm({
  initial = "",
  onSubmit,
}: Readonly<{
  initial?: string;
  onSubmit: (due: string) => void;
}>) {
  const form = useAppForm({
    ...schemaFormOptions(Due, { due: initial }),
    onSubmit: ({ value }) => {
      onSubmit(value.due);
    },
  });

  return (
    <form.AppForm>
      <form.Root className="flex w-80 flex-col gap-2 p-4">
        <form.AppField name="due">{renderDue}</form.AppField>
        <form.SubmitButton>Save</form.SubmitButton>
      </form.Root>
    </form.AppForm>
  );
}
