import { RiLockLine } from "@remixicon/react";
import { cn } from "cn";

import { m } from "@zenvie/i18n/messages";

/**
 * Tells a Friend that the Owner's Wishlist is not shared with all of the
 * Owner's Friends. It names no Circle and nobody else: an Audience must not
 * leak.
 */
export const NotSharedWithAll = ({
  className,
  name,
}: {
  readonly className: string;
  readonly name: string;
}) => (
  <span
    className={cn("text-muted-foreground flex items-center gap-1.5", className)}
  >
    <RiLockLine aria-hidden className="size-3.5 shrink-0" />
    {m.friends_wishlist_not_shared_with_all({ name })}
  </span>
);
