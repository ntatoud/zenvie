import { RiUserSearchLine } from "@remixicon/react";
import { keepPreviousData } from "@tanstack/react-query";

import { USER_SEARCH_MIN_LENGTH } from "@zenvie/contracts/friends/user-search";
import type {
  FoundUser,
  UserSearch,
} from "@zenvie/contracts/friends/user-search";
import { m } from "@zenvie/i18n/messages";
import { ListCard } from "@zenvie/ui/list-card";
import { Skeleton } from "@zenvie/ui/skeleton";

import { api } from "#/lib/api.ts";
import { EmptyState } from "#/modules/app/empty-state.tsx";
import { ListSkeleton } from "#/modules/app/list-skeleton.tsx";
import { QueryStates } from "#/modules/app/query-states.tsx";
import type { QueryMessages } from "#/modules/app/query-states.tsx";
import { UserMark } from "#/modules/app/user-mark.tsx";
import { FriendLink } from "#/modules/friends/friend-link.tsx";

const MESSAGES = {
  loadFailed: m.friends_search_load_failed,
  loading: m.friends_search_loading,
  refreshFailed: m.friends_search_refresh_failed,
} satisfies QueryMessages;

type Found = typeof FoundUser.Type;

const FoundUserName = ({ user }: { readonly user: Found }) => (
  <span className="flex min-w-0 flex-1 items-baseline gap-1.5">
    <span className="truncate text-sm font-medium">{user.displayName}</span>
    <span className="text-muted-foreground truncate text-sm">
      {m.common_handle({ handle: user.handle })}
    </span>
  </span>
);

const FoundUserRow = ({ user }: { readonly user: Found }) =>
  user.isFriend ? (
    <li className="hover:bg-muted/60 active:bg-muted flex transition-colors">
      <FriendLink friend={user}>
        <FoundUserName user={user} />
      </FriendLink>
    </li>
  ) : (
    <li className="flex min-w-0 items-center gap-3 px-3 py-2.5">
      <UserMark pictureHash={user.pictureHash} userId={user.id} />
      <FoundUserName user={user} />
    </li>
  );

const FoundUsers = ({
  query,
  search,
}: {
  readonly query: string;
  readonly search: typeof UserSearch.Type;
}) => {
  if (search.users.length === 0) {
    return (
      <EmptyState
        description={m.friends_search_empty_description({ query })}
        icon={<RiUserSearchLine aria-hidden />}
        title={m.friends_search_empty_title()}
      />
    );
  }

  return (
    <div className="flex flex-col gap-3">
      <ListCard>
        {search.users.map((user) => (
          <FoundUserRow key={user.id} user={user} />
        ))}
      </ListCard>
      {search.hasMore ? (
        <p className="text-muted-foreground text-center text-sm">
          {m.friends_search_more()}
        </p>
      ) : null}
    </div>
  );
};

const SKELETON_ROWS = [0, 1, 2] as const;

const FoundUsersSkeleton = () => (
  <ListSkeleton
    rowClassName="flex h-13 items-center gap-3 px-3"
    rows={SKELETON_ROWS}
  >
    <Skeleton className="size-8 rounded-full" />
    <Skeleton className="h-4 w-1/2" />
  </ListSkeleton>
);

/** The Users matching `query`, once it is long enough to search. */
export const UserSearchResults = ({ query }: { readonly query: string }) => {
  if (query.length < USER_SEARCH_MIN_LENGTH) {
    return (
      <p className="text-muted-foreground text-sm">
        {m.friends_search_hint({ min: USER_SEARCH_MIN_LENGTH })}
      </p>
    );
  }

  return (
    <QueryStates
      messages={MESSAGES}
      options={{
        ...api.friends.search.queryOptions({ input: { query: { query } } }),
        placeholderData: keepPreviousData,
      }}
      skeleton={<FoundUsersSkeleton />}
    >
      {(search) => <FoundUsers query={query} search={search} />}
    </QueryStates>
  );
};
