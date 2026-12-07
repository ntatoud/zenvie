import { SelectContent, SelectItem } from "@zenvie/ui/select";

import type { FieldOption } from "#/field-option.ts";

export function FormSelectOptions({
  options,
}: Readonly<{ options: readonly FieldOption[] }>) {
  return (
    <SelectContent>
      {options.map((option) => (
        <SelectItem key={option.value} value={option.value}>
          {option.label}
        </SelectItem>
      ))}
    </SelectContent>
  );
}
