import { RiSearchLine } from "@remixicon/react";

import { m } from "@zenvie/i18n/messages";
import { Skeleton } from "@zenvie/ui/skeleton";

import { BackButton } from "#/modules/app/back-button.tsx";
import { DeadEnd } from "#/modules/app/dead-end.tsx";
import { LiveStates } from "#/modules/app/query-states.tsx";
import type { QueryMessages } from "#/modules/app/query-states.tsx";
import { useMyWishlist } from "#/modules/wishlists/my-wishlists.ts";
import { OwnedWishlist } from "#/modules/wishlists/owned-wishlist.tsx";
import type { WishDetailState } from "#/modules/wishlists/wish-detail.tsx";

const MESSAGES = {
  loadFailed: m.wishlists_load_failed,
  loading: m.wishlists_loading,
  refreshFailed: m.wishlists_refresh_failed,
} satisfies QueryMessages;

const WishlistNotFound = () => (
  <DeadEnd
    back={m.wishlists_back()}
    description={m.wishlists_not_found_description()}
    icon={<RiSearchLine aria-hidden />}
    title={m.wishlists_not_found_title()}
  />
);

export const WishlistById = ({
  detail,
  id,
}: {
  readonly detail?: WishDetailState | undefined;
  readonly id: string;
}) => {
  const { onRetry, read } = useMyWishlist(id);

  return (
    <LiveStates
      className="flex flex-1 flex-col gap-6"
      messages={MESSAGES}
      onRetry={onRetry}
      read={read}
      skeleton={<Skeleton aria-hidden="true" className="h-9 w-1/2" />}
    >
      {(wishlist) =>
        wishlist === null ? (
          <WishlistNotFound />
        ) : (
          <OwnedWishlist
            back={<BackButton label={m.wishlists_back()} to="/" />}
            detail={detail}
            wishlist={wishlist}
          />
        )
      }
    </LiveStates>
  );
};
