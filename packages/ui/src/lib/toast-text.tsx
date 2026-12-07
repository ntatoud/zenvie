import { ToastAction, ToastDescription, ToastTitle } from "@ui-sdk/react/toast";

const newTab = { rel: "noreferrer", target: "_blank" } as const;

export function ToastText({
  actionHref,
}: Readonly<{ actionHref: string | undefined }>) {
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
