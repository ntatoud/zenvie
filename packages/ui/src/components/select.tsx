"use client";

import { RiArrowDownSLine, RiCheckLine } from "@remixicon/react";
import {
  SelectContent as SelectContentPrimitive,
  SelectGroupLabel as SelectGroupLabelPrimitive,
  SelectItem as SelectItemPrimitive,
  SelectItemIndicator,
  SelectSeparator as SelectSeparatorPrimitive,
  SelectTrigger as SelectTriggerPrimitive,
  SelectValue as SelectValuePrimitive,
} from "@ui-sdk/react/select";
import { cva } from "class-variance-authority";
import type { VariantProps } from "class-variance-authority";
import { cn } from "cn";
import type { ComponentProps, ReactNode } from "react";

function SelectValue({
  className,
  ...props
}: WithClassName<ComponentProps<typeof SelectValuePrimitive>>) {
  return (
    <SelectValuePrimitive
      className={cn(
        "line-clamp-1 flex flex-1 items-center gap-1.5 text-left",
        className
      )}
      {...props}
    />
  );
}

const selectTriggerVariants = cva("", {
  defaultVariants: { size: "md" },
  variants: {
    size: {
      lg: "h-10",
      md: "h-9",
      sm: "h-8",
    },
  },
});

function SelectTrigger({
  className,
  size = "md",
  children,
  ...props
}: WithClassName<
  Omit<ComponentProps<typeof SelectTriggerPrimitive>, "children">
> & {
  children?: ReactNode;
  size?: NonNullable<VariantProps<typeof selectTriggerVariants>["size"]>;
}) {
  return (
    <SelectTriggerPrimitive
      data-size={size}
      className={cn(
        "focus-visible:border-ring focus-visible:ring-ring/30 aria-invalid:border-destructive aria-invalid:ring-destructive/20 data-placeholder:text-muted-foreground dark:aria-invalid:border-destructive/50 dark:aria-invalid:ring-destructive/40 bg-input/50 flex w-fit items-center justify-between gap-1.5 rounded-3xl border border-transparent px-3 py-2 text-sm whitespace-nowrap transition-[color,box-shadow,background-color] outline-none select-none focus-visible:ring-3 disabled:cursor-not-allowed disabled:opacity-50 aria-invalid:ring-3 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
        selectTriggerVariants({ size }),
        className
      )}
      {...props}
    >
      {children}
      <RiArrowDownSLine
        aria-hidden="true"
        className="text-muted-foreground pointer-events-none size-4"
      />
    </SelectTriggerPrimitive>
  );
}

function SelectContent({
  className,
  ...props
}: WithClassName<ComponentProps<typeof SelectContentPrimitive>>) {
  return (
    <SelectContentPrimitive
      className={cn(
        "bg-popover text-popover-foreground ring-foreground/5 dark:ring-foreground/10 z-50 max-h-(--available-height) w-(--anchor-width) min-w-36 origin-(--transform-origin) scroll-py-1.5 overflow-x-hidden overflow-y-auto rounded-3xl p-1.5 shadow-lg ring-1 transition-[opacity,scale] duration-150 ease-out outline-none data-ending-style:opacity-0 data-ending-style:duration-100 data-starting-style:opacity-0 motion-safe:data-ending-style:scale-95 motion-safe:data-starting-style:scale-95",
        className
      )}
      {...props}
    />
  );
}

function SelectGroupLabel({
  className,
  ...props
}: WithClassName<ComponentProps<typeof SelectGroupLabelPrimitive>>) {
  return (
    <SelectGroupLabelPrimitive
      className={cn("text-muted-foreground px-3 py-2.5 text-xs", className)}
      {...props}
    />
  );
}

function SelectItem<Value = string>({
  className,
  children,
  ...props
}: WithClassName<
  Omit<ComponentProps<typeof SelectItemPrimitive<Value>>, "children">
> & {
  children?: ReactNode;
}) {
  return (
    <SelectItemPrimitive
      className={cn(
        "data-highlighted:bg-accent data-highlighted:text-accent-foreground data-highlighted:**:text-accent-foreground relative flex w-full cursor-default items-center gap-2.5 rounded-2xl py-2 pr-8 pl-3 text-sm font-medium outline-hidden select-none data-disabled:pointer-events-none data-disabled:opacity-50 pointer-coarse:py-2.5 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
        className
      )}
      {...props}
    >
      {children}
      <SelectItemIndicator className="pointer-events-none absolute right-2 flex size-4 items-center justify-center">
        <RiCheckLine />
      </SelectItemIndicator>
    </SelectItemPrimitive>
  );
}

function SelectSeparator({
  className,
  ...props
}: WithClassName<ComponentProps<typeof SelectSeparatorPrimitive>>) {
  return (
    <SelectSeparatorPrimitive
      className={cn(
        "bg-border pointer-events-none -mx-1.5 my-1.5 h-px",
        className
      )}
      {...props}
    />
  );
}

export type WithClassName<Props> = Omit<Props, "className"> & {
  className?: string | undefined;
};

export {
  SelectContent,
  SelectGroupLabel,
  SelectItem,
  SelectSeparator,
  SelectTrigger,
  SelectValue,
};

export { Select, SelectGroup } from "@ui-sdk/react/select";
