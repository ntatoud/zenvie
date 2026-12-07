import type { ReactNode } from "react";

import { Checkbox, CheckboxGroup } from "@zenvie/ui/checkbox";

import { FieldControlError } from "#/field-control-error.tsx";
import type { FieldOption } from "#/field-option.ts";
import { useFieldControl } from "#/use-field-control.ts";

/**
 * An option of `field.Checkboxes`, with a line under its label and a visual at
 * the row's start, such as an avatar. The visual is decorative: the label alone
 * names the box, so hide it from a screen reader.
 */
interface CheckboxOption extends FieldOption {
  readonly description?: string | undefined;
  readonly media?: ReactNode;
}

/**
 * A choice of none, one or several of `options`, of a field holding their
 * values: a list of rows, each ticked at its end, a ticked row tinted.
 */
export function FormCheckboxesField({
  options,
}: Readonly<{ options: readonly CheckboxOption[] }>) {
  const control = useFieldControl<readonly string[]>();
  const { field, id, invalid, describedBy } = control;

  return (
    <>
      <CheckboxGroup
        id={id}
        name={field.name}
        value={[...field.state.value]}
        onValueChange={(value) => {
          control.change(value);
        }}
        onBlur={field.handleBlur}
        aria-invalid={invalid}
        aria-describedby={describedBy}
        className="bg-card gap-0 divide-y overflow-hidden rounded-2xl border"
      >
        {options.map((option) => {
          const labelId = `${id}-${option.value}-label`;
          const descriptionId = `${id}-${option.value}-description`;

          return (
            <label
              className="hover:bg-muted/60 has-data-checked:bg-primary/5 flex cursor-pointer items-center gap-3 px-4 py-3 transition-colors motion-reduce:transition-none"
              key={option.value}
            >
              {option.media}
              <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                <span className="truncate text-sm font-medium" id={labelId}>
                  {option.label}
                </span>
                {option.description !== undefined && (
                  <span
                    className="text-muted-foreground text-xs"
                    id={descriptionId}
                  >
                    {option.description}
                  </span>
                )}
              </span>
              <Checkbox
                aria-labelledby={labelId}
                aria-describedby={
                  option.description === undefined ? undefined : descriptionId
                }
                value={option.value}
              />
            </label>
          );
        })}
      </CheckboxGroup>
      <FieldControlError control={control} />
    </>
  );
}
