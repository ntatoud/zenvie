import { m } from "@zenvie/i18n/messages";
import { DatePicker } from "@zenvie/ui/date-picker";

import { FieldControlError } from "#/field-control-error.tsx";
import { useFieldControl } from "#/use-field-control.ts";

/** A calendar day, held as `YYYY-MM-DD`, or `""` for none: the shape a text field of a date had. */
export function FormDateField({
  "aria-label": ariaLabel,
}: Readonly<{ "aria-label"?: string }>) {
  const control = useFieldControl();
  const { field, id, size, invalid, describedBy } = control;

  return (
    <>
      <DatePicker
        id={id}
        size={size}
        name={field.name}
        aria-label={ariaLabel}
        aria-invalid={invalid}
        aria-describedby={describedBy}
        value={field.state.value === "" ? null : field.state.value}
        onValueChange={(value) => {
          control.change(value ?? "");
        }}
        onInvalidChange={(notADate) => {
          field.setErrorMap({
            onServer: notADate ? m.form_date_invalid() : undefined,
          });
        }}
        onBlur={field.handleBlur}
        onOpenChange={(open) => {
          if (!open) {
            field.handleBlur();
          }
        }}
      />
      <FieldControlError control={control} />
    </>
  );
}
