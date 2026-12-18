import { RiArchiveLine } from "@remixicon/react";

import type { Wishlist } from "@zenvie/contracts/wishlists/wishlist";
import { m } from "@zenvie/i18n/messages";
import type { ResponsiveDialogController } from "@zenvie/ui/responsive-dialog";

import { EmptyState } from "#/modules/app/empty-state.tsx";
import { LiveListStates } from "#/modules/app/query-states.tsx";
import type { QueryMessages } from "#/modules/app/query-states.tsx";
import type { CopiedWish } from "#/modules/wishlists/copy-wish-dialog.tsx";
import {
  HistoryItem,
  HistoryWishDetail,
} from "#/modules/wishlists/history-item.tsx";
import { useArchivedWishes } from "#/modules/wishlists/own-wishes.ts";
import { WishGrid } from "#/modules/wishlists/wish-card-body.tsx";
import { WishCardsSkeleton } from "#/modules/wishlists/wish-cards-skeleton.tsx";
import { useRestoreWish } from "#/modules/wishlists/wish-changes.ts";
import {
  useCloseUnknownWish,
  useWishDetail,
} from "#/modules/wishlists/wish-detail.tsx";

const NoHistory = () => (
  <EmptyState
    description={m.wishes_history_empty_description()}
    icon={<RiArchiveLine aria-hidden />}
    title={m.wishes_history_empty_title()}
  />
);

const MESSAGES = {
  loadFailed: m.wishes_history_load_failed,
  loading: m.wishes_history_loading,
  refreshFailed: m.wishes_history_refresh_failed,
} satisfies QueryMessages;

export const HistoryList = ({
  copy,
  wishlist,
}: {
  readonly copy: ResponsiveDialogController<CopiedWish> | undefined;
  readonly wishlist: Wishlist;
}) => {
  const detail = useWishDetail();
  const { onRetry, read } = useArchivedWishes(wishlist.id);
  const restore = useRestoreWish(wishlist.id);

  useCloseUnknownWish(detail, read.isReady ? read.data : undefined);

  return (
    <LiveListStates
      empty={<NoHistory />}
      messages={MESSAGES}
      onRetry={onRetry}
      read={read}
      skeleton={<WishCardsSkeleton withAction />}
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
              <HistoryItem
                currency={wishlist.currency}
                onOpen={open}
                onRestore={restore}
                wish={wish}
              />
            )}
          </WishGrid>
          <HistoryWishDetail
            copy={copy}
            currency={wishlist.currency}
            detail={detail}
            onRestore={restore}
            wishes={wishes}
          />
        </>
      )}
    </LiveListStates>
  );
};
