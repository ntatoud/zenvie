import { ToastAction, ToastDescription, ToastTitle } from "@ui-sdk/react/toast";
import type { ReactElement } from "react";

// A link leaves the app for another site: it opens in a new tab, and the app stays where it was.
const newTab = { rel: "noreferrer", target: "_blank" } as const;

export function ToastText({
  actionHref,
}: Readonly<{ actionHref: string | undefined }>): ReactElement {
  return (
    <div className="flex min-w-0 flex-1 flex-col gap-1">
      <ToastTitle className="font-semibold" />
      <ToastDescription className="text-muted-foreground" />
      <ToastAction
        className="focus-visible:ring-ring/50 self-start rounded-sm font-medium underline underline-offset-4 focus-visible:ring-3 focus-visible:outline-none"
        {...(actionHref === undefined ? {} : newTab)}
      />
    </div>
  );
}
