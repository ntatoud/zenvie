import { RiGroupLine } from "@remixicon/react";
import { useQuery } from "@tanstack/react-query";
import { DateTime } from "effect";

import type { Friend } from "@zenvie/contracts/friends/friend";
import type { FriendRequest } from "@zenvie/contracts/friends/friend-request";
import { formatDate } from "@zenvie/i18n/format";
import { m } from "@zenvie/i18n/messages";
import { ListCard } from "@zenvie/ui/list-card";
import { Skeleton } from "@zenvie/ui/skeleton";

import { api } from "#/lib/api.ts";
import { EmptyState } from "#/modules/app/empty-state.tsx";
import { ListSkeleton } from "#/modules/app/list-skeleton.tsx";
import { LiveListStates } from "#/modules/app/query-states.tsx";
import type { QueryMessages } from "#/modules/app/query-states.tsx";
import { RetryAlert } from "#/modules/app/retry-alert.tsx";
import { FriendLink } from "#/modules/friends/friend-link.tsx";
import { FriendMenu } from "#/modules/friends/friend-menu.tsx";
import { useMyFriends } from "#/modules/friends/friends-collection.ts";
import { InviteShare } from "#/modules/friends/invite-share.tsx";
import { NameAndHandle } from "#/modules/friends/name-and-handle.tsx";
import { PendingRequestRow } from "#/modules/friends/pending-request-row.tsx";
import { ReceivedRequests } from "#/modules/friends/received-requests.tsx";
import { useOffline } from "#/modules/offline/connection.ts";

const MESSAGES = {
  loadFailed: m.friends_load_failed,
  loading: m.friends_loading,
  refreshFailed: m.friends_refresh_failed,
} satisfies QueryMessages;

type SentRequest = typeof FriendRequest.Type;

const NO_REQUESTS: readonly SentRequest[] = [];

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
  sent = NO_REQUESTS,
}: {
  readonly friends: readonly Friend[];
  readonly sent?: readonly SentRequest[];
}) => (
  <ListCard>
    {friends.map((friend) => (
      <li
        className="has-[a:hover]:bg-muted/60 has-[a:active]:bg-muted flex items-center gap-1 pr-2 transition-colors"
        key={friend.id}
      >
        <FriendLink friend={friend}>
          <span className="flex min-w-0 flex-1 flex-col gap-0.5">
            <NameAndHandle
              displayName={friend.displayName}
              handle={friend.handle}
            />
            <time
              className="text-muted-foreground text-xs"
              dateTime={DateTime.formatIso(friend.friendsSince)}
            >
              {m.friends_since({
                date: formatDate(DateTime.toDate(friend.friendsSince)),
              })}
            </time>
          </span>
        </FriendLink>
        <FriendMenu friend={friend} />
      </li>
    ))}
    {sent.map((request) => (
      <PendingRequestRow key={request.id} request={request} />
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

export const FriendsList = ({
  sent = NO_REQUESTS,
}: {
  readonly sent?: readonly SentRequest[];
}) => (
  <LiveListStates
    empty={
      sent.length === 0 ? <NoFriends /> : <Friends friends={[]} sent={sent} />
    }
    messages={MESSAGES}
    {...useMyFriends()}
    skeleton={<FriendsSkeleton />}
  >
    {(friends) => <Friends friends={friends} sent={sent} />}
  </LiveListStates>
);

export const FriendsAndRequests = () => {
  const requests = useQuery(api.friends.requests.queryOptions());
  const offline = useOffline();
  const showRetry = requests.isLoadingError && !offline;

  return (
    <div className="flex flex-1 flex-col gap-6">
      {showRetry ? (
        <RetryAlert
          isRetrying={requests.isFetching}
          message={m.friends_requests_load_failed()}
          onRetry={async () => {
            await requests.refetch();
          }}
        />
      ) : null}
      <ReceivedRequests received={requests.data?.received ?? []} />
      <FriendsList sent={requests.data?.sent ?? NO_REQUESTS} />
    </div>
  );
};
