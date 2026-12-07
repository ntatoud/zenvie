import { RiCheckLine } from "@remixicon/react";
import { MenuItemIndicator } from "@ui-sdk/react/menu";

/** The box before the label, shown unticked too: the item that holds it names the group `checkbox-item`, which colors the box once checked. */
export function MenuCheckboxIndicator() {
  return (
    <span
      aria-hidden="true"
      className="border-input group-data-checked/checkbox-item:border-primary group-data-checked/checkbox-item:bg-primary group-data-checked/checkbox-item:text-primary-foreground pointer-events-none absolute left-3 flex size-4 items-center justify-center rounded-[5px] border"
    >
      <MenuItemIndicator className="flex">
        <RiCheckLine aria-hidden="true" className="size-3" />
      </MenuItemIndicator>
    </span>
  );
}
