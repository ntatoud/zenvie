import { RiSearchLine } from "@remixicon/react";

import { m } from "@zenvie/i18n/messages";
import { Skeleton } from "@zenvie/ui/skeleton";

import { BackButton } from "#/modules/app/back-button.tsx";
import { DeadEnd } from "#/modules/app/dead-end.tsx";
import { QueryStates } from "#/modules/app/query-states.tsx";
import type { QueryMessages } from "#/modules/app/query-states.tsx";
import { OwnedWishlist } from "#/modules/wishlists/owned-wishlist.tsx";
import { wishlistByIdQueryOptions } from "#/modules/wishlists/wishlist-by-id-query.ts";

const MESSAGES = {
  loadFailed: m.wishlists_load_failed,
  loading: m.wishlists_loading,
  refreshFailed: m.wishlists_refresh_failed,
} satisfies QueryMessages;

/**
 * The page for an id none of the User's live Wishlists has. A dead end like
 * the app's 404, not an `EmptyState`: there is no list here to start, only a
 * way back, and it fills the height of the page.
 */
const WishlistNotFound = () => (
  <DeadEnd
    back={m.wishlists_back()}
    description={m.wishlists_not_found_description()}
    icon={<RiSearchLine aria-hidden />}
    title={m.wishlists_not_found_title()}
  />
);

export const WishlistById = ({ id }: { readonly id: string }) => (
  <QueryStates
    // `flex-1` hands the page's height down to `WishlistNotFound`.
    className="flex flex-1 flex-col gap-6"
    messages={MESSAGES}
    options={wishlistByIdQueryOptions(id)}
    skeleton={<Skeleton aria-hidden="true" className="h-9 w-1/2" />}
  >
    {(wishlist) =>
      wishlist === null ? (
        <WishlistNotFound />
      ) : (
        <OwnedWishlist
          back={<BackButton label={m.wishlists_back()} to="/" />}
          wishlist={wishlist}
        />
      )
    }
  </QueryStates>
);
