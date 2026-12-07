import { Switch } from "@zenvie/ui/switch";

import { FieldControlError } from "#/field-control-error.tsx";
import type { Size } from "#/size.ts";
import { useFieldControl } from "#/use-field-control.ts";

const switchSize = {
  lg: "default",
  md: "default",
  sm: "sm",
} as const satisfies Record<Size, "default" | "sm">;

export function FormSwitchField() {
  const control = useFieldControl<boolean>();
  const { field, id, size, invalid, describedBy } = control;

  return (
    <>
      <Switch
        id={id}
        name={field.name}
        size={switchSize[size]}
        checked={field.state.value}
        onCheckedChange={(checked) => {
          control.change(checked);
        }}
        onBlur={field.handleBlur}
        aria-invalid={invalid}
        aria-describedby={describedBy}
      />
      <FieldControlError control={control} />
    </>
  );
}
