import {
  SegmentedControl,
  SegmentedControlItem,
} from "@zenvie/ui/segmented-control";

import { FieldControlError } from "#/field-control-error.tsx";
import type { FieldOption } from "#/field-option.ts";
import { useFieldControl } from "#/use-field-control.ts";

/**
 * One choice among a few short `options`, always made, of a field holding its
 * value: a radio group, each option a segment as wide as the others.
 */
export function FormSegmentedField({
  options,
}: Readonly<{ options: readonly FieldOption[] }>) {
  const control = useFieldControl();
  const { field, id, invalid, describedBy } = control;

  return (
    <>
      <SegmentedControl
        id={id}
        value={field.state.value}
        onValueChange={(value) => {
          control.change(value ?? "");
        }}
        onBlur={field.handleBlur}
        aria-invalid={invalid}
        aria-describedby={describedBy}
        className="w-full"
      >
        {options.map((option) => (
          <SegmentedControlItem key={option.value} value={option.value}>
            {option.label}
          </SegmentedControlItem>
        ))}
      </SegmentedControl>
      <FieldControlError control={control} />
    </>
  );
}
