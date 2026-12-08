import { RiAddLine, RiGiftLine } from "@remixicon/react";

import type { Wishlist } from "@zenvie/contracts/wishlists/wishlist";
import { m } from "@zenvie/i18n/messages";

import { EmptyState } from "#/modules/app/empty-state.tsx";
import { LiveListStates } from "#/modules/app/query-states.tsx";
import type { QueryMessages } from "#/modules/app/query-states.tsx";
import { WriteButton } from "#/modules/offline/write-button.tsx";
import { useLiveWishes } from "#/modules/wishlists/own-wishes.ts";
import { WishCard, WishGrid } from "#/modules/wishlists/wish-card-body.tsx";
import { OwnedWishDetail } from "#/modules/wishlists/wish-card.tsx";
import type { WishActions } from "#/modules/wishlists/wish-card.tsx";
import { WishCardsSkeleton } from "#/modules/wishlists/wish-cards-skeleton.tsx";
import {
  useCloseUnknownWish,
  useFollowSavedWish,
  useWishDetail,
} from "#/modules/wishlists/wish-detail.tsx";
import type { WishDetailState } from "#/modules/wishlists/wish-detail.tsx";

const NoWishes = ({ onAdd }: { readonly onAdd: () => Promise<void> }) => (
  <EmptyState
    action={
      <WriteButton onClick={onAdd}>
        <RiAddLine aria-hidden />
        {m.wishes_add()}
      </WriteButton>
    }
    description={m.wishes_empty_description()}
    icon={<RiGiftLine aria-hidden />}
    title={m.wishes_empty_title()}
  />
);

const MESSAGES = {
  loadFailed: m.wishes_load_failed,
  loading: m.wishes_loading,
  refreshFailed: m.wishes_refresh_failed,
} satisfies QueryMessages;

export const WishesList = ({
  actions,
  detail: pageDetail,
  wishlist,
  onAdd,
}: {
  readonly actions: WishActions;
  readonly detail?: WishDetailState | undefined;
  readonly wishlist: Wishlist;
  readonly onAdd: () => Promise<void>;
}) => {
  const { followSaved, onRetry, read, unsavedIds } = useLiveWishes(wishlist.id);

  const detail = useFollowSavedWish(useWishDetail(pageDetail), followSaved);

  useCloseUnknownWish(detail, read.isReady ? read.data : undefined);

  return (
    <LiveListStates
      empty={<NoWishes onAdd={onAdd} />}
      messages={MESSAGES}
      onRetry={onRetry}
      read={read}
      skeleton={<WishCardsSkeleton />}
    >
      {(wishes) => (
        <>
          <WishGrid
            onOpen={(id) => {
              detail.onOpenChange(id);
            }}
            wishes={wishes}
          >
            {(wish, open) => (
              <WishCard
                currency={wishlist.currency}
                onOpen={open}
                wish={wish}
              />
            )}
          </WishGrid>
          <OwnedWishDetail
            actions={actions}
            currency={wishlist.currency}
            detail={detail}
            unsavedIds={unsavedIds}
            wishes={wishes}
          />
        </>
      )}
    </LiveListStates>
  );
};
