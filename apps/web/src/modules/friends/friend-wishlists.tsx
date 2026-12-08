import { RiArrowRightSLine, RiGiftLine } from "@remixicon/react";
import { Link } from "@tanstack/react-router";

import type { FriendWishlistList } from "@zenvie/contracts/wishlists/friend-wishlist";
import { formatDay } from "@zenvie/i18n/format";
import { m } from "@zenvie/i18n/messages";
import { Badge } from "@zenvie/ui/badge";
import { ListCard } from "@zenvie/ui/list-card";
import { Skeleton } from "@zenvie/ui/skeleton";

import { BackButton } from "#/modules/app/back-button.tsx";
import { EmptyState } from "#/modules/app/empty-state.tsx";
import { LiveStates } from "#/modules/app/query-states.tsx";
import { usePageTitle } from "#/modules/app/use-page-title.ts";
import { UserMark } from "#/modules/app/user-mark.tsx";
import { FriendMenu } from "#/modules/friends/friend-menu.tsx";
import { FriendPageFrame } from "#/modules/friends/friend-page-frame.tsx";
import { FriendPageSkeleton } from "#/modules/friends/friend-page-skeleton.tsx";
import { useLeaveToFriends } from "#/modules/friends/friend-wishes.ts";
import { friendHandle } from "#/modules/friends/friend-wishlists-collection.ts";
import { useFriendWishlists } from "#/modules/friends/friend-wishlists-reads.ts";
import { NotAFriend } from "#/modules/friends/not-a-friend.tsx";
import { NotSharedWithAll } from "#/modules/friends/not-shared-with-all.tsx";
import { WishCountLine } from "#/modules/wishlists/wish-count-line.tsx";

const SKELETON_ROWS = [0, 1, 2] as const;

type Data = typeof FriendWishlistList.Type;

const NoWishlists = ({ name }: { readonly name: string }) => (
  <EmptyState
    description={m.friends_wishlists_empty_description({ name })}
    icon={<RiGiftLine aria-hidden />}
    title={m.friends_wishlists_empty_title()}
  />
);

const Wishlists = ({ owner, wishlists }: Data) => (
  <ListCard aria-label={m.friends_wishlists_label({ name: owner.displayName })}>
    {wishlists.map(
      ({ eventDate, id, isPast, name, sharedWithAllFriends, wishCount }) => (
        <li
          className="has-[a:hover]:bg-muted/60 has-[a:active]:bg-muted transition-colors"
          key={id}
        >
          <Link
            className="group focus-visible:ring-ring/50 flex min-w-0 items-center gap-3 px-4 py-3 outline-none focus-visible:ring-3 focus-visible:ring-inset"
            params={{ handle: owner.handle, wishlistId: id }}
            to="/friends/$handle/$wishlistId"
          >
            <span className="flex min-w-0 flex-1 flex-col gap-0.5">
              <span className="truncate text-sm font-medium">{name}</span>
              <span className="text-muted-foreground flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
                {eventDate === null ? null : (
                  <span className="flex items-center gap-2">
                    <time dateTime={eventDate}>{formatDay(eventDate)}</time>
                    {isPast ? (
                      <Badge variant="secondary">
                        {m.friends_wishlists_past()}
                      </Badge>
                    ) : null}
                  </span>
                )}
                <WishCountLine count={wishCount} />
              </span>
              {sharedWithAllFriends ? null : (
                <NotSharedWithAll
                  className="text-xs"
                  name={owner.displayName}
                />
              )}
            </span>
            <RiArrowRightSLine
              aria-hidden
              className="text-muted-foreground group-hover:text-foreground size-4 shrink-0 transition-transform group-hover:translate-x-0.5 motion-reduce:transition-none"
            />
          </Link>
        </li>
      )
    )}
  </ListCard>
);

const FriendWishlistsSkeleton = () => (
  <FriendPageSkeleton withMark>
    <ListCard>
      {SKELETON_ROWS.map((row) => (
        <li className="flex h-16 flex-col justify-center gap-2 px-4" key={row}>
          <Skeleton className="h-4 w-1/2" />
          <Skeleton className="h-3 w-1/4" />
        </li>
      ))}
    </ListCard>
  </FriendPageSkeleton>
);

const FriendWishlistsLoaded = ({
  data,
  onRemoved,
}: {
  readonly data: Data;
  readonly onRemoved: () => Promise<void>;
}) => {
  const { owner, wishlists } = data;

  usePageTitle(owner.displayName, m.friends_title());

  return (
    <FriendPageFrame
      action={<FriendMenu edge friend={owner} onRemoved={onRemoved} />}
      back={<BackButton label={m.friends_back()} to="/friends" />}
      description={m.common_handle({ handle: owner.handle })}
      mark={
        <UserMark
          className="size-9"
          pictureUrl={owner.pictureUrl}
          userId={owner.id}
        />
      }
      title={owner.displayName}
    >
      {wishlists.length === 0 ? (
        <NoWishlists name={owner.displayName} />
      ) : (
        <Wishlists owner={owner} wishlists={wishlists} />
      )}
    </FriendPageFrame>
  );
};

const OpenFriendWishlists = ({ handle }: { readonly handle: string }) => {
  const { onRetry, read } = useFriendWishlists(handle);
  const leave = useLeaveToFriends();

  return (
    <LiveStates
      className="flex flex-1 flex-col gap-6"
      messages={{
        loadFailed: m.friends_wishlists_load_failed,
        loading: m.friends_wishlists_loading,
        refreshFailed: m.friends_wishlists_refresh_failed,
      }}
      onRetry={onRetry}
      read={read}
      skeleton={<FriendWishlistsSkeleton />}
    >
      {(data) =>
        data === null ? (
          <NotAFriend />
        ) : (
          <FriendWishlistsLoaded data={data} onRemoved={leave} />
        )
      }
    </LiveStates>
  );
};

/**
 * A Friend's Wishlists the User may see, in the server's order, each opening
 * it; a menu removes the Friend. Read from the copy on the device first. A
 * Handle that cannot name a User is not asked for, as an unknown one.
 */
export const FriendWishlists = ({ handle }: { readonly handle: string }) => {
  const friend = friendHandle(handle);

  if (friend === null) {
    return <NotAFriend />;
  }

  return <OpenFriendWishlists handle={friend} />;
};
