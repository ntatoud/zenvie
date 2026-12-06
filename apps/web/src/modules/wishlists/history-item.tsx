import { RiResetLeftLine } from "@remixicon/react";
import { useMutation } from "@tanstack/react-query";
import { DateTime } from "effect";

import type { ArchivedWish } from "@zenvie/contracts/wishlists/archived-wish";
import type { Wishlist } from "@zenvie/contracts/wishlists/wishlist";
import { formatDate, formatPrice } from "@zenvie/i18n/format";
import { m } from "@zenvie/i18n/messages";
import { Button } from "@zenvie/ui/button";

import { api } from "#/lib/api.ts";
import { invalidateOnSuccess, toastingFailure } from "#/lib/invalidate.ts";
import { archivedBecause } from "#/modules/wishlists/archive-reasons.ts";
import { WISH_KEYS } from "#/modules/wishlists/wishlist-mutations.ts";

/** One archived Wish: its title, why and when it was archived, and Restore. */
export const HistoryItem = ({
  wishlist,
  wish,
}: {
  readonly wishlist: Wishlist;
  readonly wish: ArchivedWish;
}) => {
  const restore = useMutation(
    api.wishlists.restoreWish.mutationOptions({
      ...toastingFailure(m.wishes_restore_failed),
      ...invalidateOnSuccess(...WISH_KEYS),
    })
  );

  return (
    <li className="bg-card flex items-center gap-3 rounded-2xl border p-3">
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="truncate text-sm font-medium">{wish.title}</span>
        <span className="text-muted-foreground text-xs">
          {m.wishes_history_archived_on({
            date: formatDate(DateTime.toDateUtc(wish.archivedAt)),
            reason: archivedBecause(wish.archiveReason),
          })}
        </span>
        {wish.price !== null && (
          <span className="text-muted-foreground text-xs tabular-nums">
            {formatPrice(wish.price, wishlist.currency)}
          </span>
        )}
      </div>
      <Button
        aria-label={m.wishes_restore_label({ title: wish.title })}
        disabled={restore.isPending}
        onClick={() => {
          restore.mutate({ params: { id: wish.id } });
        }}
        size="sm"
        variant="outline"
      >
        <RiResetLeftLine aria-hidden />
        {m.wishes_restore()}
      </Button>
    </li>
  );
};
