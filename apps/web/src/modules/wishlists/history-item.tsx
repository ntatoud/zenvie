import { RiResetLeftLine } from "@remixicon/react";
import { useMutation } from "@tanstack/react-query";
import { DateTime } from "effect";

import type { ArchivedWish } from "@zenvie/contracts/wishlists/archived-wish";
import { formatDate } from "@zenvie/i18n/format";
import { m } from "@zenvie/i18n/messages";
import { Button } from "@zenvie/ui/button";

import { api } from "#/lib/api.ts";
import { invalidateOnSuccess, toastingFailure } from "#/lib/invalidate.ts";
import { archivedBecause } from "#/modules/wishlists/archive-reasons.ts";
import { WishCard } from "#/modules/wishlists/wish-card-body.tsx";
import {
  useShownWish,
  WishDetail,
  WishDetailActions,
  WishLinkButton,
} from "#/modules/wishlists/wish-detail.tsx";
import type { WishDetailState } from "#/modules/wishlists/wish-detail.tsx";
import { WISH_KEYS } from "#/modules/wishlists/wishlist-mutations.ts";

const useRestoreWish = () =>
  useMutation(
    api.wishlists.restoreWish.mutationOptions({
      ...toastingFailure(m.wishes_restore_failed),
      ...invalidateOnSuccess(...WISH_KEYS),
    })
  );

const archivedOn = (wish: ArchivedWish) =>
  m.wishes_history_archived_on({
    date: formatDate(DateTime.toDateUtc(wish.archivedAt)),
    reason: archivedBecause(wish.archiveReason),
  });

export const HistoryItem = ({
  currency,
  onOpen,
  wish,
}: {
  readonly currency: string;
  readonly onOpen: () => void;
  readonly wish: ArchivedWish;
}) => {
  const restore = useRestoreWish();

  return (
    <WishCard
      byline={
        <span className="text-muted-foreground text-xs leading-tight font-semibold">
          {archivedOn(wish)}
        </span>
      }
      currency={currency}
      footer={
        <Button
          aria-label={m.wishes_restore_label({ title: wish.title })}
          className="relative z-10 w-full font-semibold"
          disabled={restore.isPending}
          onClick={() => {
            restore.mutate({ params: { id: wish.id } });
          }}
          size="sm"
          variant="secondary"
        >
          <RiResetLeftLine aria-hidden />
          {m.wishes_restore()}
        </Button>
      }
      onOpen={onOpen}
      wish={wish}
    />
  );
};

/** The detail of an archived Wish: why and when it was archived, and Restore. */
export const HistoryWishDetail = ({
  currency,
  detail,
  wishes,
}: {
  readonly currency: string;
  readonly detail: WishDetailState;
  readonly wishes: readonly ArchivedWish[];
}) => {
  const { open, wish } = useShownWish(wishes, detail.openId);
  const restore = useRestoreWish();

  return (
    <WishDetail
      currency={currency}
      noteLabel={() => m.wishes_detail_note()}
      onClose={() => {
        detail.onOpenChange(null);
      }}
      open={open}
      wish={wish}
    >
      {wish !== undefined && (
        <>
          <div className="bg-muted/60 text-muted-foreground rounded-lg px-4 py-3 text-sm font-semibold">
            {archivedOn(wish)}
          </div>
          <WishDetailActions>
            <Button
              disabled={restore.isPending}
              onClick={() => {
                restore.mutate({ params: { id: wish.id } });
              }}
              size="lg"
            >
              <RiResetLeftLine aria-hidden />
              {m.wishes_restore()}
            </Button>
            {wish.url !== null && (
              <WishLinkButton primary={false} url={wish.url} />
            )}
          </WishDetailActions>
        </>
      )}
    </WishDetail>
  );
};
