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

const ICONS: Record<
  Exclude<Kind, "new-friend" | "shared-wishlist" | "secret-wish-reserved">,
  RemixiconComponentType
> = {
  "friend-left": RiLogoutBoxRLine,
  "reservations-cancelled": RiUserUnfollowLine,
  "wish-archived": RiArchiveLine,
  "wish-changed": RiEditLine,
  "wish-deleted": RiDeleteBinLine,
  "wishlist-deleted": RiDeleteBinLine,
};

// Stands in for the title while the message is worded, so the title can be
// set in italics wherever the reader's Language puts it.
const TITLE = "\u{E000}";

/**
 * `message`, worded with `TITLE` for the title, with `title` in italics. No
 * text is dropped: a second `TITLE` gets the title in plain text.
 */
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

/** The Wishlist a Notification opens, as its route's params, if it opens one. */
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

/**
 * What tapping the Notification opens, holding `children`: a new Friend's
 * page, a Wishlist, or Reserved for every other kind, which never hides
 * (ADR 0016).
 */
const NotificationLink = ({
  notification,
  onOpen,
  children,
}: {
  readonly notification: typeof Notification.Type;
  readonly onOpen: () => void;
  readonly children: ReactNode;
}) => {
  if (notification.kind === "new-friend") {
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

/**
 * What a Notification says; a shared Wishlist's name gives way last, and a
 * Secret Wish's title is set in italics.
 */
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

/** The mark of a Notification: the User's it is about, or an icon of its kind. */
const NotificationMark = ({
  notification,
}: {
  readonly notification: typeof Notification.Type;
}) => {
  if (notification.kind === "new-friend") {
    const { friend } = notification;

    return <UserMark pictureHash={friend.pictureHash} userId={friend.id} />;
  }

  if (notification.kind === "shared-wishlist") {
    const { owner } = notification;

    return <UserMark pictureHash={owner.pictureHash} userId={owner.id} />;
  }

  if (notification.kind === "secret-wish-reserved") {
    const { reserver } = notification;

    return <UserMark pictureHash={reserver.pictureHash} userId={reserver.id} />;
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
            <NotificationWording notification={notification} />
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
