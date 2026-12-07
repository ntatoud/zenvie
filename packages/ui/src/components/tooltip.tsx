"use client";

import {
  TooltipArrow as TooltipArrowPrimitive,
  TooltipContent as TooltipContentPrimitive,
} from "@ui-sdk/react/tooltip";
import { cn } from "cn";
import type { ComponentProps, ReactNode } from "react";

function TooltipContent({
  className,
  children,
  ...props
}: Omit<
  ComponentProps<typeof TooltipContentPrimitive>,
  "className" | "children"
> & {
  className?: string | undefined;
  children?: ReactNode;
}) {
  return (
    <TooltipContentPrimitive
      className={cn(
        "bg-foreground text-background z-50 inline-flex w-fit max-w-xs origin-(--transform-origin) items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs transition-[opacity,scale] duration-100 ease-out has-data-[slot=kbd]:pr-1.5 data-ending-style:opacity-0 data-instant:transition-none data-starting-style:opacity-0 **:data-[slot=kbd]:relative **:data-[slot=kbd]:isolate **:data-[slot=kbd]:z-50 **:data-[slot=kbd]:rounded-lg motion-safe:data-ending-style:scale-95 motion-safe:data-starting-style:scale-95",
        className
      )}
      {...props}
    >
      {children}
      <TooltipArrowPrimitive className="bg-foreground fill-foreground z-50 size-2.5 translate-y-[calc(-50%-2px)] rotate-45 rounded-[2px] data-[side=bottom]:top-1 data-[side=left]:top-1/2! data-[side=left]:-right-1 data-[side=left]:-translate-y-1/2 data-[side=right]:top-1/2! data-[side=right]:-left-1 data-[side=right]:-translate-y-1/2 data-[side=top]:-bottom-2.5" />
    </TooltipContentPrimitive>
  );
}

export { TooltipContent };

export { Tooltip, TooltipTrigger } from "@ui-sdk/react/tooltip";
