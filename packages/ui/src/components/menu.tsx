"use client";

import { RiArrowRightSLine } from "@remixicon/react";
import {
  MenuCheckboxItem as MenuCheckboxItemPrimitive,
  MenuContent as MenuContentPrimitive,
  MenuContextTrigger as MenuContextTriggerPrimitive,
  MenuGroupLabel as MenuGroupLabelPrimitive,
  MenuItem as MenuItemPrimitive,
  MenuRadioItem as MenuRadioItemPrimitive,
  MenuSeparator as MenuSeparatorPrimitive,
  MenuShortcut as MenuShortcutPrimitive,
  MenuSubContent as MenuSubContentPrimitive,
  MenuSubTrigger as MenuSubTriggerPrimitive,
} from "@ui-sdk/react/menu";
import { cn } from "cn";
import type { ComponentProps, ReactNode } from "react";

import { MenuCheckboxIndicator } from "#/lib/menu-checkbox-indicator.tsx";
import { MenuEndIndicator } from "#/lib/menu-end-indicator.tsx";

const popupClassName =
  "z-50 max-h-(--available-height) min-w-48 origin-(--transform-origin) overflow-x-hidden overflow-y-auto rounded-3xl bg-popover p-1.5 scroll-py-1.5 text-popover-foreground shadow-lg ring-1 ring-foreground/5 dark:ring-foreground/10 outline-none transition-[opacity,scale] duration-150 ease-out data-ending-style:duration-100 motion-safe:data-ending-style:scale-95 data-ending-style:opacity-0 motion-safe:data-starting-style:scale-95 data-starting-style:opacity-0";

const itemClassName =
  "relative flex cursor-default items-center gap-2.5 rounded-2xl px-3 py-2 text-sm font-medium pointer-coarse:py-2.5 outline-hidden select-none data-disabled:pointer-events-none data-disabled:opacity-50 data-highlighted:bg-accent data-highlighted:text-accent-foreground [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4";

function MenuContextTrigger({
  className,
  ...props
}: WithClassName<ComponentProps<typeof MenuContextTriggerPrimitive>>) {
  return (
    <MenuContextTriggerPrimitive
      className={cn("select-none", className)}
      {...props}
    />
  );
}

function MenuContent({
  className,
  ...props
}: WithClassName<ComponentProps<typeof MenuContentPrimitive>>) {
  return (
    <MenuContentPrimitive
      className={cn(popupClassName, className)}
      {...props}
    />
  );
}

function MenuGroupLabel({
  className,
  ...props
}: WithClassName<ComponentProps<typeof MenuGroupLabelPrimitive>>) {
  return (
    <MenuGroupLabelPrimitive
      className={cn("text-muted-foreground px-3 py-2.5 text-xs", className)}
      {...props}
    />
  );
}

function MenuItem({
  className,
  ...props
}: WithClassName<ComponentProps<typeof MenuItemPrimitive>>) {
  return (
    <MenuItemPrimitive
      className={cn(
        itemClassName,
        "group/menu-item data-destructive:text-destructive data-destructive:data-highlighted:bg-destructive/10 data-destructive:data-highlighted:text-destructive dark:data-destructive:data-highlighted:bg-destructive/20 not-data-destructive:data-highlighted:**:text-accent-foreground data-destructive:*:[svg]:text-destructive",
        className
      )}
      {...props}
    />
  );
}

function MenuSubTrigger({
  className,
  children,
  ...props
}: WithClassName<ComponentProps<typeof MenuSubTriggerPrimitive>>) {
  return (
    <MenuSubTriggerPrimitive
      className={cn(
        itemClassName,
        "data-open:bg-accent data-open:text-accent-foreground",
        className
      )}
      {...props}
    >
      {children}
      <RiArrowRightSLine aria-hidden="true" className="ml-auto" />
    </MenuSubTriggerPrimitive>
  );
}

function MenuSubContent({
  className,
  ...props
}: WithClassName<ComponentProps<typeof MenuSubContentPrimitive>>) {
  return (
    <MenuSubContentPrimitive
      className={cn(popupClassName, "w-auto min-w-36", className)}
      {...props}
    />
  );
}

function MenuCheckboxItem({
  className,
  children,
  indicator = "end",
  ...props
}: WithClassName<ComponentProps<typeof MenuCheckboxItemPrimitive>> & {
  /**
   * The check after the label; a box before it, shown unticked too, which tells a choice of several from a choice
   * of one; or none, for an item whose content shows its state (a toggled icon).
   */
  indicator?: "end" | "checkbox" | "none";
}) {
  return (
    <MenuCheckboxItemPrimitive
      className={cn(
        itemClassName,
        "group/checkbox-item data-highlighted:**:text-accent-foreground pr-8",
        indicator === "checkbox" && "pr-3 pl-9.5",
        indicator === "none" && "pr-3",
        className
      )}
      {...props}
    >
      {indicator === "end" && <MenuEndIndicator />}
      {indicator === "checkbox" && <MenuCheckboxIndicator />}
      {children}
    </MenuCheckboxItemPrimitive>
  );
}

function MenuRadioItem({
  className,
  children,
  ...props
}: WithClassName<ComponentProps<typeof MenuRadioItemPrimitive>>) {
  return (
    <MenuRadioItemPrimitive
      className={cn(
        itemClassName,
        "data-highlighted:**:text-accent-foreground pr-8",
        className
      )}
      {...props}
    >
      <MenuEndIndicator />
      {children}
    </MenuRadioItemPrimitive>
  );
}

function MenuSeparator({
  className,
  ...props
}: WithClassName<ComponentProps<typeof MenuSeparatorPrimitive>>) {
  return (
    <MenuSeparatorPrimitive
      className={cn("bg-border/50 -mx-1.5 my-1.5 h-px", className)}
      {...props}
    />
  );
}

function MenuShortcut({
  className,
  ...props
}: WithClassName<ComponentProps<typeof MenuShortcutPrimitive>>) {
  return (
    <MenuShortcutPrimitive
      className={cn(
        "text-muted-foreground group-data-highlighted/menu-item:text-accent-foreground ml-auto text-xs tracking-widest",
        className
      )}
      {...props}
    />
  );
}

export type WithClassName<Props> = Omit<Props, "className" | "children"> & {
  className?: string | undefined;
  children?: ReactNode;
};

export {
  MenuCheckboxItem,
  MenuContent,
  MenuContextTrigger,
  MenuGroupLabel,
  MenuItem,
  MenuRadioItem,
  MenuSeparator,
  MenuShortcut,
  MenuSubContent,
  MenuSubTrigger,
};

export {
  Menu,
  MenuGroup,
  MenuRadioGroup,
  MenuSub,
  MenuTrigger,
  createMenuController,
} from "@ui-sdk/react/menu";
