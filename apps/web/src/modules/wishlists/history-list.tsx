import { RiArchiveLine } from "@remixicon/react";
import { useQuery } from "@tanstack/react-query";

import type { Wishlist } from "@zenvie/contracts/wishlists/wishlist";
import { m } from "@zenvie/i18n/messages";
import { matchListQuery } from "@zenvie/ui-state";
import { Skeleton } from "@zenvie/ui/skeleton";

import { api } from "#/lib/api.ts";
import { EmptyState } from "#/modules/app/empty-state.tsx";
import { RefreshFailedAlert } from "#/modules/app/refresh-failed-alert.tsx";
import { RetryAlert } from "#/modules/app/retry-alert.tsx";
import { HistoryItem } from "#/modules/wishlists/history-item.tsx";

// The skeletons are hidden from a screen reader, which hears the status instead.
const HistoryPending = () => (
  <>
    <output className="sr-only">{m.wishes_history_loading()}</output>
    <div aria-hidden="true" className="flex flex-col gap-2">
      <Skeleton className="h-16 rounded-2xl" />
      <Skeleton className="h-16 rounded-2xl" />
    </div>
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
  const history = useQuery(
    api.wishlists.history.queryOptions({
      input: { params: { id: wishlist.id } },
    })
  );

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
        <ul className="flex flex-col gap-2">
          {data.map((wish) => (
            <HistoryItem key={wish.id} wish={wish} wishlist={wishlist} />
          ))}
        </ul>
      </>
    ),
  });
};
