import { m } from "@zenvie/i18n/messages";
import { Combobox, ComboboxInput } from "@zenvie/ui/combobox";

import { FieldControlError } from "#/field-control-error.tsx";
import type { FieldOption } from "#/field-option.ts";
import { FormComboboxOptions } from "#/form-combobox-options.tsx";
import { useFieldControl } from "#/use-field-control.ts";

function selectedOf(value: string) {
  if (value === "") {
    return null;
  }

  return value;
}

export function FormComboboxField({
  options,
  placeholder,
  empty = m.form_nothing_found(),
  clearable = false,
}: Readonly<{
  options: readonly FieldOption[];
  placeholder?: string;
  empty?: string;
  clearable?: boolean;
}>) {
  const control = useFieldControl();
  const { field, id, size, invalid, describedBy } = control;

  const labels = new Map(options.map((option) => [option.value, option.label]));

  return (
    <>
      <Combobox
        itemToLabel={(value) => labels.get(value) ?? value}
        value={selectedOf(field.state.value)}
        onValueChange={(value) => {
          control.change(value ?? "");
        }}
        name={field.name}
      >
        <ComboboxInput
          id={id}
          placeholder={placeholder}
          showClear={clearable && field.state.value !== ""}
          size={size}
          className="w-full"
          onBlur={field.handleBlur}
          aria-invalid={invalid}
          aria-describedby={describedBy}
        />
        <FormComboboxOptions options={options} empty={empty} />
      </Combobox>
      <FieldControlError control={control} />
    </>
  );
}
