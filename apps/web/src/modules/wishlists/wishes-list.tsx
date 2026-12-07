import { RiAddLine, RiGiftLine } from "@remixicon/react";
import { useQuery } from "@tanstack/react-query";

import type { Wishlist } from "@zenvie/contracts/wishlists/wishlist";
import { m } from "@zenvie/i18n/messages";
import { matchListQuery } from "@zenvie/ui-state";
import { Button } from "@zenvie/ui/button";

import { api } from "#/lib/api.ts";
import { EmptyState } from "#/modules/app/empty-state.tsx";
import { RefreshFailedAlert } from "#/modules/app/refresh-failed-alert.tsx";
import { RetryAlert } from "#/modules/app/retry-alert.tsx";
import { wishGridClassName } from "#/modules/wishlists/wish-card-body.tsx";
import { OwnedWishDetail, WishCard } from "#/modules/wishlists/wish-card.tsx";
import type { WishActions } from "#/modules/wishlists/wish-card.tsx";
import { WishCardsSkeleton } from "#/modules/wishlists/wish-cards-skeleton.tsx";
import { useWishDetail } from "#/modules/wishlists/wish-detail.tsx";
import type { WishDetailState } from "#/modules/wishlists/wish-detail.tsx";

const WishesPending = () => (
  <>
    <output className="sr-only">{m.wishes_loading()}</output>
    <WishCardsSkeleton />
  </>
);

const NoWishes = ({ onAdd }: { readonly onAdd: () => Promise<void> }) => (
  <EmptyState
    action={
      <Button onClick={onAdd}>
        <RiAddLine aria-hidden />
        {m.wishes_add()}
      </Button>
    }
    description={m.wishes_empty_description()}
    icon={<RiGiftLine aria-hidden />}
    title={m.wishes_empty_title()}
  />
);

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
  const detail = useWishDetail(pageDetail);

  const wishes = useQuery(
    api.wishlists.wishes.queryOptions({
      input: { params: { id: wishlist.id } },
    })
  );

  const retry = async () => {
    await wishes.refetch();
  };

  return matchListQuery(wishes, {
    Empty: ({ refreshError }) => (
      <>
        <RefreshFailedAlert
          error={refreshError}
          message={m.wishes_refresh_failed()}
        />
        <NoWishes onAdd={onAdd} />
      </>
    ),
    Error: () => (
      <RetryAlert
        isRetrying={wishes.isFetching}
        message={m.wishes_load_failed()}
        onRetry={retry}
      />
    ),
    Pending: () => <WishesPending />,
    Success: ({ data, refreshError }) => (
      <>
        <RefreshFailedAlert
          error={refreshError}
          message={m.wishes_refresh_failed()}
        />
        <ul className={wishGridClassName}>
          {data.map((wish) => (
            <WishCard
              currency={wishlist.currency}
              key={wish.id}
              onOpen={() => {
                detail.onOpenChange(wish.id);
              }}
              wish={wish}
            />
          ))}
        </ul>
        <OwnedWishDetail
          actions={actions}
          currency={wishlist.currency}
          detail={detail}
          wishes={data}
        />
      </>
    ),
  });
};
