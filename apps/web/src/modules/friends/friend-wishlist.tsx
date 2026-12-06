import { RiGiftLine } from "@remixicon/react";
import { useQuery } from "@tanstack/react-query";
import type { Option } from "effect";
import { useId } from "react";

import type {
  FriendWish,
  OpenedFriendWishlist,
} from "@zenvie/contracts/wishlists/friend-wishlist";
import { m } from "@zenvie/i18n/messages";
import { matchQuery } from "@zenvie/ui-state";
import { Skeleton } from "@zenvie/ui/skeleton";

import { BackButton } from "#/modules/app/back-button.tsx";
import { EmptyState } from "#/modules/app/empty-state.tsx";
import { FriendLoadError } from "#/modules/friends/friend-load-error.tsx";
import { FriendPageFrame } from "#/modules/friends/friend-page-frame.tsx";
import { FriendPagePending } from "#/modules/friends/friend-page-pending.tsx";
import { FriendWishCard } from "#/modules/friends/friend-wish-card.tsx";
import {
  friendWishlistHeading,
  friendWishlistQuery,
  isWishlistId,
  splitByReservation,
} from "#/modules/friends/friend-wishes.ts";
import { NotAFriend } from "#/modules/friends/not-a-friend.tsx";
import { NotSharedWithAll } from "#/modules/friends/not-shared-with-all.tsx";
import { SecretWishes } from "#/modules/friends/secret-wishes.tsx";
import { WishCardsSkeleton } from "#/modules/wishlists/wish-cards-skeleton.tsx";

/** A titled section of Wishes; with none, `empty` in their place. */
const WishesSection = ({
  currency,
  empty,
  ownerName,
  title,
  wishes,
}: {
  readonly currency: string;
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
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          {wishes.map((wish) => (
            <FriendWishCard
              currency={currency}
              key={wish.id}
              ownerName={ownerName}
              wish={wish}
            />
          ))}
        </ul>
      )}
    </section>
  );
};

const Wishes = ({
  currency,
  name,
  wishes,
}: {
  readonly currency: string;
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
        empty={m.friends_wishlist_available_none()}
        ownerName={name}
        title={m.friends_wishlist_available()}
        wishes={available}
      />
      <WishesSection
        currency={currency}
        empty={m.friends_wishlist_reserved_none()}
        ownerName={name}
        title={m.friends_wishlist_reserved()}
        wishes={reserved}
      />
    </div>
  );
};

const FriendWishlistPending = () => (
  <FriendPagePending label={m.friends_wishlist_loading()}>
    <div className="flex flex-col gap-3">
      <Skeleton className="h-6 w-32 rounded-full" />
      <WishCardsSkeleton withAction />
    </div>
  </FriendPagePending>
);

const FriendWishlistLoaded = ({
  data,
  refreshError,
}: {
  readonly data: typeof OpenedFriendWishlist.Type;
  readonly refreshError: Option.Option<unknown>;
}) => {
  const { owner, wishlist } = data;
  const name = owner.displayName;
  const { subtitle, title } = friendWishlistHeading(data);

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
      refreshError={refreshError}
      refreshFailed={m.friends_wishlist_refresh_failed()}
      title={title}
    >
      {wishlist.sharedWithAllFriends ? null : (
        <NotSharedWithAll className="text-sm" name={name} />
      )}
      <Wishes
        currency={wishlist.currency}
        name={name}
        wishes={wishlist.wishes}
      />
      <SecretWishes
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
  handle,
  wishlistId,
}: {
  readonly handle: string;
  readonly wishlistId: string;
}) => {
  const friendWishlist = useQuery(friendWishlistQuery(handle, wishlistId));

  const retry = async () => {
    await friendWishlist.refetch();
  };

  return matchQuery(friendWishlist, {
    Error: ({ error }) => (
      <FriendLoadError
        error={error}
        isRetrying={friendWishlist.isFetching}
        message={m.friends_wishlist_load_failed()}
        onRetry={retry}
      />
    ),
    Pending: () => <FriendWishlistPending />,
    Success: ({ data, refreshError }) => (
      <FriendWishlistLoaded data={data} refreshError={refreshError} />
    ),
  });
};

/**
 * No menu here: the Friend's own page has it, so choosing their Circles never
 * reads as this Wishlist's. An id that cannot name a Wishlist is not asked
 * for: the same answer as an unknown one.
 */
export const FriendWishlist = ({
  handle,
  wishlistId,
}: {
  readonly handle: string;
  readonly wishlistId: string;
}) => {
  if (!isWishlistId(wishlistId)) {
    return <NotAFriend />;
  }

  return <OpenFriendWishlist handle={handle} wishlistId={wishlistId} />;
};
