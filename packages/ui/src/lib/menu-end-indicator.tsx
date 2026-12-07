import { RiCheckLine } from "@remixicon/react";
import { MenuItemIndicator } from "@ui-sdk/react/menu";

/** The check after the label of a chosen item. */
export function MenuEndIndicator() {
  return (
    <span className="pointer-events-none absolute right-2 flex items-center justify-center">
      <MenuItemIndicator>
        <RiCheckLine aria-hidden="true" />
      </MenuItemIndicator>
    </span>
  );
}
