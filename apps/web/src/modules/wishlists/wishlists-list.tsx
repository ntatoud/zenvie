import { RiAddLine, RiArrowRightSLine, RiGiftLine } from "@remixicon/react";
import { Link } from "@tanstack/react-router";

import type { ListedWishlist } from "@zenvie/contracts/wishlists/listed-wishlist";
import { formatDay } from "@zenvie/i18n/format";
import { m } from "@zenvie/i18n/messages";
import { Badge } from "@zenvie/ui/badge";
import { Button } from "@zenvie/ui/button";
import { ListCard } from "@zenvie/ui/list-card";
import { Skeleton } from "@zenvie/ui/skeleton";

import { EmptyState } from "#/modules/app/empty-state.tsx";
import { ListSkeleton } from "#/modules/app/list-skeleton.tsx";
import { LiveListStates } from "#/modules/app/query-states.tsx";
import type { QueryMessages } from "#/modules/app/query-states.tsx";
import { OnlineOnly } from "#/modules/offline/online-only.tsx";
import { AudienceLine } from "#/modules/wishlists/audience-line.tsx";
import { useMyWishlists } from "#/modules/wishlists/my-wishlists.ts";
import { WishCountLine } from "#/modules/wishlists/wish-count-line.tsx";

const MESSAGES = {
  loadFailed: m.wishlists_list_load_failed,
  loading: m.wishlists_list_loading,
  refreshFailed: m.wishlists_list_refresh_failed,
} satisfies QueryMessages;

export const WishlistItem = ({
  wishlist,
}: {
  readonly wishlist: ListedWishlist;
}) => (
  <li className="has-[a:hover]:bg-muted/60 has-[a:active]:bg-muted transition-colors">
    <Link
      className="group focus-visible:ring-ring/50 flex min-w-0 items-center gap-3 px-4 py-3 outline-none focus-visible:ring-3 focus-visible:ring-inset"
      params={{ id: wishlist.id }}
      to="/wishlists/$id"
    >
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="truncate text-sm font-medium">{wishlist.name}</span>
        <span className="text-muted-foreground flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
          {wishlist.eventDate === null ? null : (
            <span className="flex items-center gap-2">
              <time dateTime={wishlist.eventDate}>
                {formatDay(wishlist.eventDate)}
              </time>
              {wishlist.isPast ? (
                <Badge variant="secondary">{m.wishlists_past()}</Badge>
              ) : null}
            </span>
          )}
          <WishCountLine count={wishlist.wishCount} />
          <AudienceLine audience={wishlist.audience} />
        </span>
      </span>
      <RiArrowRightSLine
        aria-hidden
        className="text-muted-foreground group-hover:text-foreground size-4 shrink-0 transition-transform group-hover:translate-x-0.5 motion-reduce:transition-none"
      />
    </Link>
  </li>
);

const NoWishlists = ({ onCreate }: { readonly onCreate: () => void }) => (
  <EmptyState
    action={
      <OnlineOnly>
        {(disabled) => (
          <Button disabled={disabled} onClick={onCreate}>
            <RiAddLine aria-hidden data-icon="inline-start" />
            {m.wishlists_create()}
          </Button>
        )}
      </OnlineOnly>
    }
    description={m.wishlists_empty_description()}
    icon={<RiGiftLine aria-hidden />}
    title={m.wishlists_empty_title()}
  />
);

const SKELETON_ROWS = [0, 1, 2] as const;

const WishlistsSkeleton = () => (
  <ListSkeleton rowClassName="flex h-16 items-center px-4" rows={SKELETON_ROWS}>
    <Skeleton className="h-4 w-1/2" />
  </ListSkeleton>
);

/**
 * The User's live Wishlists, in the order the server gives, each with who
 * sees it; tapping one opens it. With none, the empty state offers to create one.
 */
export const WishlistsList = ({
  onCreate,
}: {
  readonly onCreate: () => void;
}) => {
  const { onRetry, read } = useMyWishlists();

  return (
    <LiveListStates
      empty={<NoWishlists onCreate={onCreate} />}
      messages={MESSAGES}
      onRetry={onRetry}
      read={read}
      skeleton={<WishlistsSkeleton />}
    >
      {(wishlists) => (
        <ListCard>
          {wishlists.map((wishlist) => (
            <WishlistItem key={wishlist.id} wishlist={wishlist} />
          ))}
        </ListCard>
      )}
    </LiveListStates>
  );
};
