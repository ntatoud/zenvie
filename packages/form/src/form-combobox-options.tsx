import {
  ComboboxContent,
  ComboboxEmpty,
  ComboboxItem,
  ComboboxList,
} from "@zenvie/ui/combobox";

import type { FieldOption } from "#/field-option.ts";

export function FormComboboxOptions({
  options,
  empty,
}: Readonly<{ options: readonly FieldOption[]; empty: string }>) {
  return (
    <ComboboxContent>
      <ComboboxEmpty>{empty}</ComboboxEmpty>
      <ComboboxList>
        {options.map((option) => (
          <ComboboxItem
            key={option.value}
            value={option.value}
            label={option.label}
          >
            {option.label}
          </ComboboxItem>
        ))}
      </ComboboxList>
    </ComboboxContent>
  );
}
