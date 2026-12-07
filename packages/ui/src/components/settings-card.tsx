import { cn } from "cn";
import type { ComponentProps, ReactElement } from "react";

import { ListCard } from "@zenvie/ui/list-card";

/**
 * A card of settings, one per row: each `Field` it holds is a row, what it is on the left (`SettingsRowText`), its
 * control on the right (`SettingsRowControl`), stacked while the card is narrow (`@xl` and its variants, not `sm`: the
 * width of the card follows the layout around it, not the window alone).
 */
export function SettingsCard({
  className,
  ...props
}: ComponentProps<"div">): ReactElement {
  return (
    <div className="@container">
      <ListCard
        // The card keeps the props of a div, the element it is drawn as.
        render={<div {...props} />}
        className={cn(
          "*:data-[slot=field]:grid *:data-[slot=field]:gap-x-8 *:data-[slot=field]:gap-y-2 *:data-[slot=field]:px-5 *:data-[slot=field]:py-4",
          "@xl:*:data-[slot=field]:grid-cols-[minmax(0,1fr)_minmax(0,20rem)] @xl:*:data-[slot=field]:items-center",
          className
        )}
      />
    </div>
  );
}

export function SettingsRowText({
  className,
  ...props
}: ComponentProps<"div">): ReactElement {
  return <div className={cn("flex flex-col gap-1", className)} {...props} />;
}

export function SettingsRowControl({
  className,
  ...props
}: ComponentProps<"div">): ReactElement {
  return <div className={cn("flex flex-col gap-2", className)} {...props} />;
}

export function SettingsCardFooter({
  className,
  ...props
}: ComponentProps<"div">): ReactElement {
  return (
    <div
      className={cn(
        "bg-muted/50 flex items-center justify-end gap-3 px-5 py-3",
        className
      )}
      {...props}
    />
  );
}
