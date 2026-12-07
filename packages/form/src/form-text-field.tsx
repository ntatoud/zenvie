import type { ComponentProps } from "react";

import { Input } from "@zenvie/ui/input";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
} from "@zenvie/ui/input-group";

import { FieldControlError } from "#/field-control-error.tsx";
import { useFieldControl } from "#/use-field-control.ts";

/**
 * A text input; with a `prefix`, an input group showing it before the text
 * (`@` before a Handle). The prefix is not part of the value and is hidden
 * from a screen reader: the label and description say what it means.
 */
export function FormTextField({
  autoComplete,
  disabled,
  placeholder,
  prefix,
  type,
  inputMode,
  "aria-label": ariaLabel,
}: Pick<
  ComponentProps<typeof Input>,
  | "autoComplete"
  | "disabled"
  | "placeholder"
  | "type"
  | "inputMode"
  | "aria-label"
> & { readonly prefix?: string }) {
  const control = useFieldControl();
  const { field, id, size, invalid, describedBy } = control;

  const inputProps = {
    "aria-describedby": describedBy,
    "aria-invalid": invalid,
    "aria-label": ariaLabel,
    autoComplete,
    disabled,
    id,
    inputMode,
    name: field.name,
    onBlur: field.handleBlur,
    onValueChange: control.change,
    placeholder,
    type,
    value: field.state.value,
  };

  return (
    <>
      {prefix === undefined ? (
        <Input size={size} {...inputProps} />
      ) : (
        <InputGroup size={size}>
          <InputGroupAddon aria-hidden="true">{prefix}</InputGroupAddon>
          <InputGroupInput {...inputProps} />
        </InputGroup>
      )}
      <FieldControlError control={control} />
    </>
  );
}
