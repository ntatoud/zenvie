import { RiGiftLine } from "@remixicon/react";
import { useId } from "react";

import type {
  FriendWish,
  OpenedFriendWishlist,
} from "@zenvie/contracts/wishlists/friend-wishlist";
import { m } from "@zenvie/i18n/messages";
import { Skeleton } from "@zenvie/ui/skeleton";

import { BackButton } from "#/modules/app/back-button.tsx";
import { EmptyState } from "#/modules/app/empty-state.tsx";
import { LiveStates } from "#/modules/app/query-states.tsx";
import { usePageTitle } from "#/modules/app/use-page-title.ts";
import { FriendPageFrame } from "#/modules/friends/friend-page-frame.tsx";
import { FriendPageSkeleton } from "#/modules/friends/friend-page-skeleton.tsx";
import {
  FriendWishCard,
  FriendWishDetail,
} from "#/modules/friends/friend-wish-card.tsx";
import {
  friendWishlistHeading,
  isWishlistId,
  splitByReservation,
} from "#/modules/friends/friend-wishes.ts";
import { friendHandle } from "#/modules/friends/friend-wishlists-collection.ts";
import { useOpenedFriendWishlist } from "#/modules/friends/friend-wishlists-reads.ts";
import { NotAFriend } from "#/modules/friends/not-a-friend.tsx";
import { NotSharedWithAll } from "#/modules/friends/not-shared-with-all.tsx";
import { SecretWishes } from "#/modules/friends/secret-wishes.tsx";
import { WishGrid } from "#/modules/wishlists/wish-card-body.tsx";
import { WishCardsSkeleton } from "#/modules/wishlists/wish-cards-skeleton.tsx";
import {
  useCloseUnknownWish,
  useWishDetail,
} from "#/modules/wishlists/wish-detail.tsx";
import type { WishDetailState } from "#/modules/wishlists/wish-detail.tsx";

const WishesSection = ({
  currency,
  detail,
  empty,
  ownerName,
  title,
  wishes,
}: {
  readonly currency: string;
  readonly detail: WishDetailState;
  readonly empty: string;
  readonly ownerName: string;
  readonly title: string;
  readonly wishes: readonly FriendWish[];
}) => {
  const headingId = useId();

  return (
    <section aria-labelledby={headingId} className="flex flex-col gap-3">
      <h2 className="font-heading text-base font-semibold" id={headingId}>
        {title}
      </h2>
      {wishes.length === 0 ? (
        <p className="text-muted-foreground text-sm">{empty}</p>
      ) : (
        <WishGrid
          onOpen={(id) => {
            detail.onOpenChange(id);
          }}
          wishes={wishes}
        >
          {(wish, open) => (
            <FriendWishCard
              currency={currency}
              onOpen={open}
              ownerName={ownerName}
              wish={wish}
            />
          )}
        </WishGrid>
      )}
    </section>
  );
};

const Wishes = ({
  currency,
  detail,
  name,
  wishes,
}: {
  readonly currency: string;
  readonly detail: WishDetailState;
  readonly name: string;
  readonly wishes: readonly FriendWish[];
}) => {
  if (wishes.length === 0) {
    return (
      <EmptyState
        description={m.friends_wishlist_no_wishes_description({ name })}
        icon={<RiGiftLine aria-hidden />}
        title={m.friends_wishlist_no_wishes_title()}
      />
    );
  }

  const { available, reserved } = splitByReservation(wishes);

  return (
    <div className="flex flex-col gap-8">
      <WishesSection
        currency={currency}
        detail={detail}
        empty={m.friends_wishlist_available_none()}
        ownerName={name}
        title={m.friends_wishlist_available()}
        wishes={available}
      />
      <WishesSection
        currency={currency}
        detail={detail}
        empty={m.friends_wishlist_reserved_none()}
        ownerName={name}
        title={m.friends_wishlist_reserved()}
        wishes={reserved}
      />
      <FriendWishDetail
        currency={currency}
        detail={detail}
        noteLabel={() => m.friends_wish_detail_note({ name })}
        ownerName={name}
        wishes={wishes}
      />
    </div>
  );
};

const FriendWishlistSkeleton = () => (
  <FriendPageSkeleton>
    <div className="flex flex-col gap-3">
      <Skeleton className="h-6 w-32 rounded-full" />
      <WishCardsSkeleton withAction />
    </div>
  </FriendPageSkeleton>
);

const FriendWishlistLoaded = ({
  data,
  detail: pageDetail,
}: {
  readonly data: typeof OpenedFriendWishlist.Type;
  readonly detail: WishDetailState | undefined;
}) => {
  const { owner, wishlist } = data;
  const name = owner.displayName;
  const { subtitle, title } = friendWishlistHeading(data);

  usePageTitle(title, m.friends_title());
  const detail = useWishDetail(pageDetail);

  useCloseUnknownWish(detail, [...wishlist.wishes, ...wishlist.secretWishes]);

  return (
    <FriendPageFrame
      back={
        <BackButton
          label={m.friends_wishlist_back({ name })}
          params={{ handle: owner.handle }}
          to="/friends/$handle"
        />
      }
      description={subtitle}
      title={title}
    >
      {wishlist.sharedWithAllFriends ? null : (
        <NotSharedWithAll className="text-sm" name={name} />
      )}
      <Wishes
        currency={wishlist.currency}
        detail={detail}
        name={name}
        wishes={wishlist.wishes}
      />
      <SecretWishes
        detail={detail}
        target={{
          currency: wishlist.currency,
          handle: owner.handle,
          ownerName: name,
          wishlistId: wishlist.id,
        }}
        wishes={wishlist.secretWishes}
      />
    </FriendPageFrame>
  );
};

const OpenFriendWishlist = ({
  detail,
  handle,
  wishlistId,
}: {
  readonly detail: WishDetailState | undefined;
  readonly handle: string;
  readonly wishlistId: string;
}) => {
  const { onRetry, read } = useOpenedFriendWishlist(handle, wishlistId);

  return (
    <LiveStates
      className="flex flex-1 flex-col gap-6"
      messages={{
        loadFailed: m.friends_wishlist_load_failed,
        loading: m.friends_wishlist_loading,
        refreshFailed: m.friends_wishlist_refresh_failed,
      }}
      onRetry={onRetry}
      read={read}
      skeleton={<FriendWishlistSkeleton />}
    >
      {(data) =>
        data === null ? (
          <NotAFriend />
        ) : (
          <FriendWishlistLoaded data={data} detail={detail} />
        )
      }
    </LiveStates>
  );
};

/**
 * No menu here: the Friend's own page has it, so choosing their Circles never
 * reads as this Wishlist's. A Handle or an id that cannot name one is not
 * asked for: the same answer as an unknown one.
 */
export const FriendWishlist = ({
  detail,
  handle,
  wishlistId,
}: {
  readonly detail?: WishDetailState | undefined;
  readonly handle: string;
  readonly wishlistId: string;
}) => {
  const friend = friendHandle(handle);

  if (friend === null || !isWishlistId(wishlistId)) {
    return <NotAFriend />;
  }

  return (
    <OpenFriendWishlist
      detail={detail}
      handle={friend}
      wishlistId={wishlistId}
    />
  );
};
