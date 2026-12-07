import { RiArrowRightSLine } from "@remixicon/react";
import { Link } from "@tanstack/react-router";
import type { ReactNode } from "react";

import { UserMark } from "#/modules/app/user-mark.tsx";

/** A row's link to a Friend's Wishlists: their mark, `children` for the words, and a chevron. */
export const FriendLink = ({
  children,
  friend,
}: {
  readonly children: ReactNode;
  readonly friend: {
    readonly handle: string;
    readonly id: string;
    readonly pictureHash: string | null;
  };
}) => (
  <Link
    className="group focus-visible:ring-ring/50 flex min-w-0 flex-1 items-center gap-3 px-3 py-2.5 outline-none focus-visible:ring-3 focus-visible:ring-inset"
    params={{ handle: friend.handle }}
    to="/friends/$handle"
  >
    <UserMark pictureHash={friend.pictureHash} userId={friend.id} />
    {children}
    <RiArrowRightSLine
      aria-hidden
      className="text-muted-foreground group-hover:text-foreground size-4 shrink-0 transition-transform group-hover:translate-x-0.5 motion-reduce:transition-none"
    />
  </Link>
);
