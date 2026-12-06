import type { ReactNode } from "react";

import { Skeleton } from "@zenvie/ui/skeleton";

/**
 * A Friend's page while it loads: `label` for a screen reader, and for the
 * eye the skeleton of its header, with the Friend's mark when `withMark`, then
 * `children`.
 */
export const FriendPagePending = ({
  children,
  label,
  withMark = false,
}: {
  readonly children: ReactNode;
  readonly label: string;
  readonly withMark?: boolean;
}) => (
  <>
    <output className="sr-only">{label}</output>
    <div aria-hidden="true" className="flex flex-col gap-6">
      <div className="flex items-start gap-3">
        {withMark ? <Skeleton className="size-9 rounded-full" /> : null}
        <div className="flex flex-col gap-1">
          <Skeleton className="h-9 w-56" />
          <Skeleton className="h-5 w-40 rounded-full" />
        </div>
      </div>
      {children}
    </div>
  </>
);
