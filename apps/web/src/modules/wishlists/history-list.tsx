import { RiArchiveLine } from "@remixicon/react";
import { useQuery } from "@tanstack/react-query";

import type { Wishlist } from "@zenvie/contracts/wishlists/wishlist";
import { m } from "@zenvie/i18n/messages";
import { matchListQuery } from "@zenvie/ui-state";

import { api } from "#/lib/api.ts";
import { EmptyState } from "#/modules/app/empty-state.tsx";
import { RefreshFailedAlert } from "#/modules/app/refresh-failed-alert.tsx";
import { RetryAlert } from "#/modules/app/retry-alert.tsx";
import {
  HistoryItem,
  HistoryWishDetail,
} from "#/modules/wishlists/history-item.tsx";
import { WishGrid } from "#/modules/wishlists/wish-card-body.tsx";
import { WishCardsSkeleton } from "#/modules/wishlists/wish-cards-skeleton.tsx";
import {
  useCloseUnknownWish,
  useWishDetail,
} from "#/modules/wishlists/wish-detail.tsx";

const HistoryPending = () => (
  <>
    <output className="sr-only">{m.wishes_history_loading()}</output>
    <WishCardsSkeleton withAction />
  </>
);

const NoHistory = () => (
  <EmptyState
    description={m.wishes_history_empty_description()}
    icon={<RiArchiveLine aria-hidden />}
    title={m.wishes_history_empty_title()}
  />
);

export const HistoryList = ({ wishlist }: { readonly wishlist: Wishlist }) => {
  const detail = useWishDetail();

  const history = useQuery(
    api.wishlists.history.queryOptions({
      input: { params: { id: wishlist.id } },
    })
  );

  useCloseUnknownWish(detail, history.data);

  const retry = async () => {
    await history.refetch();
  };

  return matchListQuery(history, {
    Empty: ({ refreshError }) => (
      <>
        <RefreshFailedAlert
          error={refreshError}
          message={m.wishes_history_refresh_failed()}
        />
        <NoHistory />
      </>
    ),
    Error: () => (
      <RetryAlert
        isRetrying={history.isFetching}
        message={m.wishes_history_load_failed()}
        onRetry={retry}
      />
    ),
    Pending: () => <HistoryPending />,
    Success: ({ data, refreshError }) => (
      <>
        <RefreshFailedAlert
          error={refreshError}
          message={m.wishes_history_refresh_failed()}
        />
        <WishGrid
          onOpen={(id) => {
            detail.onOpenChange(id);
          }}
          wishes={data}
        >
          {(wish, open) => (
            <HistoryItem
              currency={wishlist.currency}
              onOpen={open}
              wish={wish}
            />
          )}
        </WishGrid>
        <HistoryWishDetail
          currency={wishlist.currency}
          detail={detail}
          wishes={data}
        />
      </>
    ),
  });
};
