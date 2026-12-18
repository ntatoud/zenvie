import { RiResetLeftLine } from "@remixicon/react";
import { DateTime } from "effect";

import type { ArchivedWish } from "@zenvie/contracts/wishlists/archived-wish";
import { formatDate } from "@zenvie/i18n/format";
import { m } from "@zenvie/i18n/messages";
import type { ResponsiveDialogController } from "@zenvie/ui/responsive-dialog";

import { WriteButton } from "#/modules/offline/write-button.tsx";
import { archivedBecause } from "#/modules/wishlists/archive-reasons.ts";
import { CopyWishButton } from "#/modules/wishlists/copy-wish-dialog.tsx";
import type { CopiedWish } from "#/modules/wishlists/copy-wish-dialog.tsx";
import { WishCard } from "#/modules/wishlists/wish-card-body.tsx";
import {
  OwnWishDetail,
  WishDetailActions,
  WishLinkButton,
} from "#/modules/wishlists/wish-detail.tsx";
import type { WishDetailState } from "#/modules/wishlists/wish-detail.tsx";

type Restore = (id: string) => Promise<boolean>;

const archivedOn = (wish: ArchivedWish) =>
  m.wishes_history_archived_on({
    date: formatDate(DateTime.toDateUtc(wish.archivedAt)),
    reason: archivedBecause(wish.archiveReason),
  });

export const HistoryItem = ({
  currency,
  onOpen,
  onRestore,
  wish,
}: {
  readonly currency: string;
  readonly onOpen: () => void;
  readonly onRestore: Restore;
  readonly wish: ArchivedWish;
}) => (
  <WishCard
    byline={
      <span className="text-muted-foreground text-xs leading-tight font-semibold">
        {archivedOn(wish)}
      </span>
    }
    currency={currency}
    footer={
      <WriteButton
        aria-label={m.wishes_restore_label({ title: wish.title })}
        className="relative z-10 w-full font-semibold"
        wrapperClassName="grid w-full"
        onClick={async () => {
          await onRestore(wish.id);
        }}
        size="sm"
        variant="secondary"
      >
        <RiResetLeftLine aria-hidden />
        {m.wishes_restore()}
      </WriteButton>
    }
    onOpen={onOpen}
    wish={wish}
  />
);

/** The detail of an archived Wish: why and when it was archived, Restore, and Copy to…. */
export const HistoryWishDetail = ({
  copy,
  currency,
  detail,
  onRestore,
  wishes,
}: {
  readonly copy: ResponsiveDialogController<CopiedWish> | undefined;
  readonly currency: string;
  readonly detail: WishDetailState;
  readonly onRestore: Restore;
  readonly wishes: readonly ArchivedWish[];
}) => (
  <OwnWishDetail currency={currency} detail={detail} wishes={wishes}>
    {(wish) => (
      <>
        <div className="bg-muted/60 text-muted-foreground rounded-lg px-4 py-3 text-sm font-semibold">
          {archivedOn(wish)}
        </div>
        <WishDetailActions>
          <WriteButton
            onClick={async () => {
              await onRestore(wish.id);
            }}
            size="lg"
          >
            <RiResetLeftLine aria-hidden />
            {m.wishes_restore()}
          </WriteButton>
          {wish.url !== null && (
            <WishLinkButton primary={false} url={wish.url} />
          )}
          <CopyWishButton controller={copy} wish={wish} />
        </WishDetailActions>
      </>
    )}
  </OwnWishDetail>
);
