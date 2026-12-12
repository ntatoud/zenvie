import {
  RiArchiveLine,
  RiCloseLine,
  RiDeleteBinLine,
  RiEditLine,
  RiGroupLine,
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

import { UserMark } from "#/modules/app/user-mark.tsx";
import { wordingOf } from "#/modules/notifications/notification-wording.ts";
import { WriteButton } from "#/modules/offline/write-button.tsx";

type Kind = (typeof Notification.Type)["kind"];

type WithUserMark = Extract<
  typeof Notification.Type,
  {
    readonly kind:
      | "new-friend"
      | "friend-request"
      | "friend-request-accepted"
      | "shared-wishlist"
      | "secret-wish-reserved";
  }
>;

const ICONS: Record<
  Exclude<Kind, WithUserMark["kind"]>,
  RemixiconComponentType
> = {
  "contribution-added": RiGroupLine,
  "contribution-cancelled": RiCloseLine,
  "contribution-withdrawn": RiGroupLine,
  "friend-left": RiLogoutBoxRLine,
  "reservations-cancelled": RiUserUnfollowLine,
  "wish-archived": RiArchiveLine,
  "wish-changed": RiEditLine,
  "wish-deleted": RiDeleteBinLine,
  "wishlist-deleted": RiDeleteBinLine,
};

const TITLE = "\u{E000}";

const withTitle = (message: string, title: string) => {
  const [before = "", ...after] = message.split(TITLE);

  return (
    <>
      {before}
      <em>{title}</em>
      {after.join(title)}
    </>
  );
};

const wishlistOf = (notification: typeof Notification.Type) => {
  if (notification.kind === "shared-wishlist") {
    return {
      handle: notification.owner.handle,
      wishlistId: notification.wishlist.id,
    };
  }

  if (notification.kind === "secret-wish-reserved") {
    return {
      handle: notification.owner.handle,
      wishlistId: notification.wishlistId,
    };
  }

  return null;
};

const linkClassName =
  "focus-visible:ring-ring/50 flex min-w-0 flex-1 items-center gap-3 px-3 py-2.5 outline-none focus-visible:ring-3 focus-visible:ring-inset";

const NotificationLink = ({
  notification,
  onOpen,
  children,
}: {
  readonly notification: typeof Notification.Type;
  readonly onOpen: () => void;
  readonly children: ReactNode;
}) => {
  if (notification.kind === "friend-request") {
    return (
      <Link
        className={linkClassName}
        hash="friend-requests"
        onClick={onOpen}
        to="/friends"
      >
        {children}
      </Link>
    );
  }

  if (
    notification.kind === "new-friend" ||
    notification.kind === "friend-request-accepted"
  ) {
    return (
      <Link
        className={linkClassName}
        onClick={onOpen}
        params={{ handle: notification.friend.handle }}
        to="/friends/$handle"
      >
        {children}
      </Link>
    );
  }

  const wishlist = wishlistOf(notification);

  if (wishlist !== null) {
    return (
      <Link
        className={linkClassName}
        onClick={onOpen}
        params={wishlist}
        to="/friends/$handle/$wishlistId"
      >
        {children}
      </Link>
    );
  }

  return (
    <Link className={linkClassName} onClick={onOpen} to="/reserved">
      {children}
    </Link>
  );
};

const NotificationWording = ({
  notification,
}: {
  readonly notification: typeof Notification.Type;
}) => {
  if (notification.kind === "shared-wishlist") {
    return (
      <span className="flex min-w-0 gap-1">
        <span className="truncate">
          {m.notifications_shared_wishlist({
            handle: notification.owner.handle,
          })}
        </span>{" "}
        <em className="max-w-1/2 shrink-0 truncate pr-0.5">
          {notification.wishlist.name}
        </em>
      </span>
    );
  }

  if (notification.kind === "secret-wish-reserved") {
    const { owner, reserver, wish } = notification;

    return withTitle(
      m.notifications_secret_wish_reserved({
        owner: owner.handle,
        reserver: reserver.handle,
        title: TITLE,
      }),
      wish.title
    );
  }

  return wordingOf(notification);
};

const userOf = (notification: WithUserMark) => {
  switch (notification.kind) {
    case "new-friend":
    case "friend-request-accepted": {
      return notification.friend;
    }

    case "friend-request": {
      return notification.requester;
    }

    case "shared-wishlist": {
      return notification.owner;
    }

    case "secret-wish-reserved": {
      return notification.reserver;
    }

    default: {
      return notification satisfies never;
    }
  }
};

const hasUserMark = (
  notification: typeof Notification.Type
): notification is WithUserMark => !(notification.kind in ICONS);

const NotificationMark = ({
  notification,
}: {
  readonly notification: typeof Notification.Type;
}) => {
  if (hasUserMark(notification)) {
    const { id, pictureUrl } = userOf(notification);

    return <UserMark pictureUrl={pictureUrl} userId={id} />;
  }

  const Icon = ICONS[notification.kind];

  return (
    <span className="bg-muted text-muted-foreground flex size-8 items-center justify-center rounded-full">
      <Icon aria-hidden className="size-4" />
    </span>
  );
};

export const NotificationItem = ({
  notification,
  now,
  onOpen,
  onDelete,
}: {
  readonly notification: typeof Notification.Type;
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
        <span className={cn("relative shrink-0", read ? "opacity-60" : null)}>
          <NotificationMark notification={notification} />
          {read ? null : (
            <span className="bg-primary ring-background absolute top-0 right-0 size-2.5 rounded-full ring-2">
              <span className="sr-only">{m.notifications_unread()}</span>
            </span>
          )}
        </span>
        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span
            className={cn(
              "truncate text-sm",
              read ? "text-muted-foreground" : "font-medium"
            )}
          >
            <NotificationWording notification={notification} />
          </span>
          <time
            className="text-muted-foreground text-xs"
            dateTime={DateTime.formatIso(updatedAt)}
          >
            {formatTimeAgo(DateTime.toDate(updatedAt), now)}
          </time>
        </span>
      </NotificationLink>
      <WriteButton
        aria-label={m.notifications_delete()}
        onClick={onDelete}
        size="icon"
        variant="ghost"
      >
        <RiCloseLine aria-hidden />
      </WriteButton>
    </li>
  );
};
