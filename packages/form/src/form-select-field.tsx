import { cn } from "cn";

import { Select, SelectTrigger, SelectValue } from "@zenvie/ui/select";

import { FieldControlError } from "#/field-control-error.tsx";
import type { FieldOption } from "#/field-option.ts";
import { FormSelectOptions } from "#/form-select-options.tsx";
import { textSize } from "#/size.ts";
import { useFieldControl } from "#/use-field-control.ts";

const selectedValue = <SelectValue />;

function itemsOf(
  options: readonly FieldOption[],
  noneLabel: string | undefined
) {
  if (noneLabel === undefined) {
    return [...options];
  }

  return [{ label: noneLabel, value: "" }, ...options];
}

function selectedOf(value: string, noneLabel: string | undefined) {
  if (value === "" && noneLabel === undefined) {
    return null;
  }

  return value;
}

export function FormSelectField({
  options,
  placeholder = "",
  noneLabel,
}: Readonly<{
  options: readonly FieldOption[];
  placeholder?: string;
  noneLabel?: string;
}>) {
  const control = useFieldControl();
  const { field, id, size, invalid, describedBy } = control;

  const items = itemsOf(options, noneLabel);

  return (
    <>
      <Select
        items={items}
        value={selectedOf(field.state.value, noneLabel)}
        onValueChange={(value) => {
          control.change(value ?? "");
        }}
        placeholder={placeholder}
        name={field.name}
        onOpenChange={(open) => {
          if (!open) {
            field.handleBlur();
          }
        }}
      >
        <SelectTrigger
          id={id}
          size={size}
          // oxlint-disable-next-line shadcn/require-static-classes -- the linter reads no import; textSize is a map of static classes
          className={cn("w-full", textSize[size], "pointer-coarse:text-base")}
          aria-invalid={invalid}
          aria-describedby={describedBy}
        >
          {selectedValue}
        </SelectTrigger>
        <FormSelectOptions options={items} />
      </Select>
      <FieldControlError control={control} />
    </>
  );
}
