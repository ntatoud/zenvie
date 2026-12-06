import { RiArrowRightSLine, RiGroupLine } from "@remixicon/react";
import { Link } from "@tanstack/react-router";
import { DateTime } from "effect";

import type { Friend } from "@zenvie/contracts/friends/friend";
import { formatDate } from "@zenvie/i18n/format";
import { m } from "@zenvie/i18n/messages";
import { ListCard } from "@zenvie/ui/list-card";
import { Skeleton } from "@zenvie/ui/skeleton";

import { api } from "#/lib/api.ts";
import { EmptyState } from "#/modules/app/empty-state.tsx";
import { ListSkeleton } from "#/modules/app/list-skeleton.tsx";
import { ListQueryStates } from "#/modules/app/query-states.tsx";
import type { QueryMessages } from "#/modules/app/query-states.tsx";
import { UserMark } from "#/modules/app/user-mark.tsx";
import { FriendMenu } from "#/modules/friends/friend-menu.tsx";
import { InviteShare } from "#/modules/friends/invite-share.tsx";

const MESSAGES = {
  loadFailed: m.friends_load_failed,
  loading: m.friends_loading,
  refreshFailed: m.friends_refresh_failed,
} satisfies QueryMessages;

const NoFriends = () => (
  <EmptyState
    action={<InviteShare variant="default" />}
    description={m.friends_empty_description()}
    icon={<RiGroupLine aria-hidden />}
    title={m.friends_empty_title()}
  />
);

export const Friends = ({
  friends,
}: {
  readonly friends: readonly Friend[];
}) => (
  <ListCard>
    {friends.map((friend) => (
      <li
        className="has-[a:hover]:bg-muted/60 has-[a:active]:bg-muted flex items-center gap-1 pr-2 transition-colors"
        key={friend.id}
      >
        <Link
          className="group focus-visible:ring-ring/50 flex min-w-0 flex-1 items-center gap-3 px-3 py-2.5 outline-none focus-visible:ring-3 focus-visible:ring-inset"
          params={{ handle: friend.handle }}
          to="/friends/$handle"
        >
          <UserMark pictureHash={friend.pictureHash} userId={friend.id} />
          <span className="flex min-w-0 flex-1 flex-col gap-0.5">
            <span className="flex min-w-0 items-baseline gap-1.5">
              <span className="truncate text-sm font-medium">
                {friend.displayName}
              </span>
              <span className="text-muted-foreground truncate text-sm">
                {m.common_handle({ handle: friend.handle })}
              </span>
            </span>
            <time
              className="text-muted-foreground text-xs"
              dateTime={DateTime.formatIso(friend.friendsSince)}
            >
              {m.friends_since({
                date: formatDate(DateTime.toDate(friend.friendsSince)),
              })}
            </time>
          </span>
          <RiArrowRightSLine
            aria-hidden
            className="text-muted-foreground group-hover:text-foreground size-4 shrink-0 transition-transform group-hover:translate-x-0.5 motion-reduce:transition-none"
          />
        </Link>
        <FriendMenu friend={friend} />
      </li>
    ))}
  </ListCard>
);

const SKELETON_ROWS = [0, 1, 2] as const;

const FriendsSkeleton = () => (
  <ListSkeleton
    rowClassName="flex h-16 items-center gap-3 px-3"
    rows={SKELETON_ROWS}
  >
    <Skeleton className="size-8 rounded-full" />
    <Skeleton className="h-4 w-1/2" />
  </ListSkeleton>
);

export const FriendsList = () => (
  <ListQueryStates
    empty={<NoFriends />}
    messages={MESSAGES}
    options={api.friends.list.queryOptions()}
    skeleton={<FriendsSkeleton />}
  >
    {(friends) => <Friends friends={friends} />}
  </ListQueryStates>
);
