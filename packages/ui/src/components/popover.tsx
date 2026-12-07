"use client";

import {
  PopoverContent as PopoverContentPrimitive,
  PopoverDescription as PopoverDescriptionPrimitive,
  PopoverTitle as PopoverTitlePrimitive,
} from "@ui-sdk/react/popover";
import { cn } from "cn";
import type { ComponentProps } from "react";

function PopoverContent({
  className,
  ...props
}: Omit<ComponentProps<typeof PopoverContentPrimitive>, "className"> & {
  className?: string | undefined;
}) {
  return (
    <PopoverContentPrimitive
      className={cn(
        "bg-popover text-popover-foreground ring-foreground/5 dark:ring-foreground/10 z-50 flex w-72 origin-(--transform-origin) flex-col gap-4 rounded-3xl p-4 text-sm shadow-lg ring-1 outline-hidden transition-[opacity,scale] duration-150 ease-out data-ending-style:opacity-0 data-ending-style:duration-100 data-starting-style:opacity-0 motion-safe:data-ending-style:scale-95 motion-safe:data-starting-style:scale-95",
        className
      )}
      {...props}
    />
  );
}

function PopoverHeader({ className, ...props }: ComponentProps<"div">) {
  return (
    <div
      data-slot="popover-header"
      className={cn("flex flex-col gap-1 text-sm", className)}
      {...props}
    />
  );
}

function PopoverTitle({
  className,
  ...props
}: Omit<ComponentProps<typeof PopoverTitlePrimitive>, "className"> & {
  className?: string | undefined;
}) {
  return (
    <PopoverTitlePrimitive
      className={cn("text-base font-medium", className)}
      {...props}
    />
  );
}

function PopoverDescription({
  className,
  ...props
}: Omit<ComponentProps<typeof PopoverDescriptionPrimitive>, "className"> & {
  className?: string | undefined;
}) {
  return (
    <PopoverDescriptionPrimitive
      className={cn("text-muted-foreground", className)}
      {...props}
    />
  );
}

export { PopoverContent, PopoverDescription, PopoverHeader, PopoverTitle };

export { Popover, PopoverClose, PopoverTrigger } from "@ui-sdk/react/popover";
