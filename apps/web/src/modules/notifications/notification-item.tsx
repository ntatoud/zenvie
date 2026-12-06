import {
  RiArchiveLine,
  RiCloseLine,
  RiDeleteBinLine,
  RiEditLine,
  RiLogoutBoxRLine,
  RiUserUnfollowLine,
} from "@remixicon/react";
import type { RemixiconComponentType } from "@remixicon/react";
import { Link } from "@tanstack/react-router";
import { cn } from "cn";
import { DateTime } from "effect";
import type { ReactNode } from "react";

import type { Notification } from "@zenvie/contracts/notifications/notification";
import { formatTimeAgo } from "@zenvie/i18n/format";
import { m } from "@zenvie/i18n/messages";
import { Button } from "@zenvie/ui/button";

import { UserMark } from "#/modules/app/user-mark.tsx";
import { wordingOf } from "#/modules/notifications/notification-wording.ts";

type Kind = (typeof Notification.Type)["kind"];

const ICONS: Record<Exclude<Kind, "new-friend">, RemixiconComponentType> = {
  "friend-left": RiLogoutBoxRLine,
  "reservations-cancelled": RiUserUnfollowLine,
  "wish-archived": RiArchiveLine,
  "wish-changed": RiEditLine,
  "wish-deleted": RiDeleteBinLine,
  "wishlist-deleted": RiDeleteBinLine,
};

const linkClassName =
  "focus-visible:ring-ring/50 flex min-w-0 flex-1 items-center gap-3 px-3 py-2.5 outline-none focus-visible:ring-3 focus-visible:ring-inset";

/**
 * What tapping the Notification opens, holding `children`: a new Friend's
 * page, or Reserved for every other kind, which never hides (ADR 0016).
 */
const NotificationLink = ({
  notification,
  onOpen,
  children,
}: {
  readonly notification: typeof Notification.Type;
  readonly onOpen: () => void;
  readonly children: ReactNode;
}) =>
  notification.kind === "new-friend" ? (
    <Link
      className={linkClassName}
      onClick={onOpen}
      params={{ handle: notification.friend.handle }}
      to="/friends/$handle"
    >
      {children}
    </Link>
  ) : (
    <Link className={linkClassName} onClick={onOpen} to="/reserved">
      {children}
    </Link>
  );

/** The mark of a Notification: the new Friend's, or an icon of its kind. */
const NotificationMark = ({
  notification,
}: {
  readonly notification: typeof Notification.Type;
}) => {
  if (notification.kind === "new-friend") {
    const { friend } = notification;

    return <UserMark pictureHash={friend.pictureHash} userId={friend.id} />;
  }

  const Icon = ICONS[notification.kind];

  return (
    <span className="bg-muted text-muted-foreground flex size-8 items-center justify-center rounded-full">
      <Icon aria-hidden className="size-4" />
    </span>
  );
};

/**
 * One Notification, worded in the reader's Language: tapping it marks it read
 * and opens its subject, or Reserved for a Reservation; × deletes it. An unread one
 * carries a dot; a read one steps back. Every row has the same height: its
 * text holds to one line.
 */
export const NotificationItem = ({
  notification,
  now,
  onOpen,
  onDelete,
}: {
  readonly notification: typeof Notification.Type;
  /** What its time is counted back from. */
  readonly now: Date;
  readonly onOpen: () => void;
  readonly onDelete: () => void;
}) => {
  const { read, updatedAt } = notification;

  return (
    <li
      className={cn(
        "has-[a:hover]:bg-muted/60 has-[a:active]:bg-muted flex h-16 items-center gap-1 pr-2 transition-colors",
        read ? null : "bg-primary/5"
      )}
    >
      <NotificationLink notification={notification} onOpen={onOpen}>
        <span className={cn("shrink-0", read ? "opacity-60" : null)}>
          <NotificationMark notification={notification} />
        </span>
        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span
            className={cn(
              "truncate text-sm",
              read ? "text-muted-foreground" : "font-medium"
            )}
          >
            {wordingOf(notification)}
          </span>
          <time
            className="text-muted-foreground text-xs"
            dateTime={DateTime.formatIso(updatedAt)}
          >
            {formatTimeAgo(DateTime.toDate(updatedAt), now)}
          </time>
        </span>
        {read ? null : (
          <span className="bg-primary size-2 shrink-0 rounded-full">
            <span className="sr-only">{m.notifications_unread()}</span>
          </span>
        )}
      </NotificationLink>
      <Button
        aria-label={m.notifications_delete()}
        onClick={onDelete}
        size="icon"
        variant="ghost"
      >
        <RiCloseLine aria-hidden />
      </Button>
    </li>
  );
};
