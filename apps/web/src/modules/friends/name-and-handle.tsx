import { cn } from "cn";

import { m } from "@zenvie/i18n/messages";

export const NameAndHandle = ({
  className,
  displayName,
  handle,
}: {
  readonly className?: string;
  readonly displayName: string;
  readonly handle: string;
}) => (
  <span className={cn("flex min-w-0 items-baseline gap-1.5", className)}>
    <span className="truncate text-sm font-medium">{displayName}</span>
    <span className="text-muted-foreground truncate text-sm">
      {m.common_handle({ handle })}
    </span>
  </span>
);
