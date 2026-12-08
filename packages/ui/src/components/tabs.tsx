import {
  Tabs as TabsPrimitive,
  TabsIndicator,
  TabsList as TabsListPrimitive,
  TabsPanel as TabsPanelPrimitive,
  TabsTab as TabsTabPrimitive,
} from "@ui-sdk/react/tabs";
import { cn } from "cn";
import type { ComponentProps, ReactNode } from "react";

/** @systomic-parts TabsList TabsPanel */
function Tabs<Value extends string = string>({
  className,
  ...props
}: Omit<ComponentProps<typeof TabsPrimitive<Value>>, "className"> & {
  className?: string | undefined;
}) {
  return (
    <TabsPrimitive<Value>
      className={cn("flex flex-col gap-4", className)}
      {...props}
    />
  );
}

function TabsList({
  className,
  children,
  ...props
}: Omit<ComponentProps<typeof TabsListPrimitive>, "className" | "children"> & {
  className?: string | undefined;
  children?: ReactNode;
}) {
  return (
    <TabsListPrimitive
      className={cn(
        "bg-muted text-muted-foreground relative isolate inline-flex h-9 w-fit items-center rounded-full p-1",
        className
      )}
      {...props}
    >
      <TabsIndicator className="bg-background dark:border-input dark:bg-input absolute top-(--active-tab-top) left-(--active-tab-left) -z-10 h-(--active-tab-height) w-(--active-tab-width) rounded-full shadow-sm transition-[top,left,width,height] duration-200 ease-out data-[activation-direction=none]:transition-none motion-reduce:transition-none dark:border" />
      {children}
    </TabsListPrimitive>
  );
}

function TabsTab({
  className,
  ...props
}: Omit<ComponentProps<typeof TabsTabPrimitive>, "className"> & {
  className?: string | undefined;
}) {
  return (
    <TabsTabPrimitive
      className={cn(
        "text-foreground/60 dark:text-muted-foreground hover:text-foreground dark:hover:text-foreground focus-visible:border-ring focus-visible:ring-ring/30 data-selected:text-foreground hit-area relative inline-flex h-7 flex-1 items-center justify-center gap-2 rounded-full border border-transparent px-3 py-1 text-sm font-medium whitespace-nowrap transition-colors outline-none focus-visible:ring-3 data-disabled:pointer-events-none data-disabled:opacity-50 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
        className
      )}
      {...props}
    />
  );
}

function TabsPanel({
  className,
  ...props
}: Omit<ComponentProps<typeof TabsPanelPrimitive>, "className"> & {
  className?: string | undefined;
}) {
  return (
    <TabsPanelPrimitive className={cn("outline-none", className)} {...props} />
  );
}

export { Tabs, TabsList, TabsPanel, TabsTab };
