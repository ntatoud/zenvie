import { cn } from "cn";
import type { ReactNode } from "react";

import { UserMark } from "#/modules/app/user-mark.tsx";
import { NameAndHandle } from "#/modules/friends/name-and-handle.tsx";

/**
 * A list row for a User who is not a Friend, so it opens nothing: their mark,
 * name and Handle, `status` under them, then `actions`. `dimmed` fades all but
 * the actions.
 */
export const UserRow = ({
  actions,
  dimmed = false,
  status,
  user,
}: {
  readonly actions: ReactNode;
  readonly dimmed?: boolean;
  readonly status?: string;
  readonly user: {
    readonly displayName: string;
    readonly handle: string;
    readonly id: string;
    readonly pictureUrl: string | null;
  };
}) => (
  <li className="flex min-w-0 items-start gap-3 px-3 py-2.5">
    <UserMark
      className={cn(dimmed && "opacity-60")}
      pictureUrl={user.pictureUrl}
      userId={user.id}
    />
    <div className="flex min-w-0 flex-1 flex-col gap-2">
      <span
        className={cn("flex min-w-0 flex-col gap-0.5", dimmed && "opacity-60")}
      >
        <NameAndHandle displayName={user.displayName} handle={user.handle} />
        {status === undefined ? null : (
          <span className="text-muted-foreground text-xs">{status}</span>
        )}
      </span>
      <div className="flex flex-wrap gap-2">{actions}</div>
    </div>
  </li>
);
