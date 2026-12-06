import { RiNotification3Line } from "@remixicon/react";
import { Link } from "@tanstack/react-router";

import { m } from "@zenvie/i18n/messages";
import { buttonVariants } from "@zenvie/ui/button";

import { UnreadBadge } from "#/modules/notifications/unread-badge.tsx";
import { useUnreadCount } from "#/modules/notifications/unread-count.ts";

export const NotificationsBell = () => {
  const count = useUnreadCount();

  return (
    <Link
      activeProps={{ "aria-current": "page" }}
      className={buttonVariants({
        className: "aria-[current=page]:text-primary relative",
        size: "icon-lg",
        variant: "ghost",
      })}
      to="/notifications"
    >
      <RiNotification3Line aria-hidden className="size-5" />
      <span className="sr-only">{m.app_tab_notifications()}</span>
      <UnreadBadge className="top-1 right-1" count={count} />
    </Link>
  );
};
