import { RiArrowDownSLine, RiCloseLine } from "@remixicon/react";
import { ComboboxClear, ComboboxTrigger } from "@ui-sdk/react/combobox";

import { m } from "@zenvie/i18n/messages";
import { InputGroupAddon, InputGroupButton } from "@zenvie/ui/input-group";

/** The button that empties the input, or else the one that shows the options. */
export function ComboboxInputButtons({
  disabled,
  showClear,
  showTrigger,
}: Readonly<{
  disabled: boolean;
  showClear: boolean;
  showTrigger: boolean;
}>) {
  return (
    <InputGroupAddon align="inline-end">
      {showClear && (
        <ComboboxClear
          render={<InputGroupButton variant="ghost" size="icon-xs" />}
          aria-label={m.ui_clear()}
          disabled={disabled}
        >
          <RiCloseLine aria-hidden="true" />
        </ComboboxClear>
      )}
      {showTrigger && !showClear && (
        <ComboboxTrigger
          render={<InputGroupButton variant="ghost" size="icon-xs" />}
          aria-label={m.ui_show_options()}
          disabled={disabled}
        >
          <RiArrowDownSLine
            aria-hidden="true"
            className="text-muted-foreground"
          />
        </ComboboxTrigger>
      )}
    </InputGroupAddon>
  );
}
