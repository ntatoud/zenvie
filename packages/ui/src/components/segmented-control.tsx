import {
  SegmentedControl as SegmentedControlPrimitive,
  SegmentedControlIndicator,
  SegmentedControlItem as SegmentedControlItemPrimitive,
} from "@ui-sdk/react/segmented-control";
import { cn } from "cn";
import type { ComponentProps, ReactNode } from "react";

function SegmentedControl<Value extends string = string>({
  className,
  children,
  ...props
}: Omit<
  ComponentProps<typeof SegmentedControlPrimitive<Value>>,
  "className" | "children"
> & {
  className?: string | undefined;
  children?: ReactNode;
}) {
  return (
    <SegmentedControlPrimitive<Value>
      className={cn(
        "bg-muted text-muted-foreground group/segmented-control relative isolate inline-flex w-fit items-center rounded-full p-1 data-[orientation=horizontal]:h-9 data-[orientation=vertical]:flex-col data-[orientation=vertical]:items-stretch data-[orientation=vertical]:rounded-2xl",
        className
      )}
      {...props}
    >
      <SegmentedControlIndicator className="bg-background dark:border-input dark:bg-input absolute top-(--segmented-control-indicator-top) left-(--segmented-control-indicator-left) -z-10 h-(--segmented-control-indicator-height) w-(--segmented-control-indicator-width) rounded-full shadow-sm transition-[top,left,width,height] duration-200 ease-out data-[activation-direction=none]:transition-none motion-reduce:transition-none dark:border" />
      {children}
    </SegmentedControlPrimitive>
  );
}

function SegmentedControlItem({
  className,
  ...props
}: Omit<ComponentProps<typeof SegmentedControlItemPrimitive>, "className"> & {
  className?: string | undefined;
}) {
  return (
    <SegmentedControlItemPrimitive
      className={cn(
        "text-foreground/60 dark:text-muted-foreground hover:text-foreground dark:hover:text-foreground focus-visible:border-ring focus-visible:ring-ring/30 data-checked:text-foreground hit-area relative inline-flex h-7 flex-1 items-center justify-center gap-2 rounded-full border border-transparent px-3 py-1 text-sm font-medium whitespace-nowrap transition-colors outline-none group-data-[orientation=vertical]/segmented-control:w-full group-data-[orientation=vertical]/segmented-control:justify-start group-data-[orientation=vertical]/segmented-control:rounded-2xl focus-visible:ring-3 data-disabled:pointer-events-none data-disabled:opacity-50 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
        className
      )}
      {...props}
    />
  );
}

export { SegmentedControl, SegmentedControlItem };
