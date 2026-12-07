"use client";

import { RiCheckLine } from "@remixicon/react";
import {
  ComboboxContent as ComboboxContentPrimitive,
  ComboboxEmpty as ComboboxEmptyPrimitive,
  ComboboxInput as ComboboxInputPrimitive,
  ComboboxItem as ComboboxItemPrimitive,
  ComboboxItemIndicator,
  ComboboxList as ComboboxListPrimitive,
} from "@ui-sdk/react/combobox";
import { cn } from "cn";
import type { ComponentProps, ReactNode } from "react";

import { InputGroup, inputGroupInputClassName } from "@zenvie/ui/input-group";

import { ComboboxInputButtons } from "#/lib/combobox-input-buttons.tsx";

function ComboboxInput({
  className,
  disabled = false,
  showTrigger = true,
  showClear = false,
  size = "md",
  ...props
}: Omit<ComponentProps<typeof ComboboxInputPrimitive>, "className" | "size"> & {
  className?: string | undefined;
  showTrigger?: boolean;
  showClear?: boolean;
  size?: NonNullable<ComponentProps<typeof InputGroup>["size"]>;
}) {
  return (
    <InputGroup size={size} className={cn("w-auto", className)}>
      <ComboboxInputPrimitive
        className={inputGroupInputClassName}
        disabled={disabled}
        {...props}
      />
      <ComboboxInputButtons
        disabled={disabled}
        showClear={showClear}
        showTrigger={showTrigger}
      />
    </InputGroup>
  );
}

function ComboboxContent({
  className,
  ...props
}: WithClassName<ComponentProps<typeof ComboboxContentPrimitive>>) {
  return (
    <ComboboxContentPrimitive
      className={cn(
        "bg-popover text-popover-foreground ring-foreground/5 dark:ring-foreground/10 z-50 flex max-h-(--available-height) w-(--anchor-width) max-w-(--available-width) min-w-[calc(var(--anchor-width)+--spacing(7))] origin-(--transform-origin) flex-col overflow-hidden rounded-3xl shadow-lg ring-1 transition-[opacity,scale] duration-150 ease-out data-ending-style:opacity-0 data-ending-style:duration-100 data-starting-style:opacity-0 motion-safe:data-ending-style:scale-95 motion-safe:data-starting-style:scale-95",
        className
      )}
      {...props}
    />
  );
}

function ComboboxList({
  className,
  ...props
}: WithClassName<ComponentProps<typeof ComboboxListPrimitive>>) {
  return (
    <ComboboxListPrimitive
      className={cn(
        "no-scrollbar max-h-72 min-h-0 scroll-py-1.5 overflow-y-auto overscroll-contain p-1.5",
        className
      )}
      {...props}
    />
  );
}

function ComboboxItem<Value = string>({
  className,
  children,
  ...props
}: WithClassName<ComponentProps<typeof ComboboxItemPrimitive<Value>>>) {
  return (
    <ComboboxItemPrimitive
      className={cn(
        "data-highlighted:bg-accent data-highlighted:text-accent-foreground data-highlighted:**:text-accent-foreground relative flex w-full cursor-default items-center gap-2.5 rounded-2xl py-2 pr-8 pl-3 text-sm font-medium outline-hidden select-none data-disabled:pointer-events-none data-disabled:opacity-50 pointer-coarse:py-2.5 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
        className
      )}
      {...props}
    >
      {children}
      <ComboboxItemIndicator className="pointer-events-none absolute right-2 flex size-4 items-center justify-center">
        <RiCheckLine aria-hidden="true" />
      </ComboboxItemIndicator>
    </ComboboxItemPrimitive>
  );
}

function ComboboxEmpty({
  className,
  ...props
}: WithClassName<ComponentProps<typeof ComboboxEmptyPrimitive>>) {
  return (
    <ComboboxEmptyPrimitive
      className={cn(
        "text-muted-foreground w-full justify-center text-center text-sm data-empty:flex data-empty:py-2",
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
  ComboboxContent,
  ComboboxEmpty,
  ComboboxInput,
  ComboboxItem,
  ComboboxList,
};

export { Combobox } from "@ui-sdk/react/combobox";
